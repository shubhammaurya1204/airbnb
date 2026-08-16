const Listing = require("../models/listing.js");
const Booking = require("../models/booking.js");
const ExpressError = require("../utils/ExpressError.js");
const Razorpay = require("razorpay");

// Helper function to instantiate Razorpay safely
const getRazorpayInstance = () => {
  const key_id = process.env.RAZORPAY_KEY_ID ? process.env.RAZORPAY_KEY_ID.trim() : "";
  const key_secret = process.env.RAZORPAY_KEY_SECRET ? process.env.RAZORPAY_KEY_SECRET.trim() : "";
  if (!key_id || !key_secret) {
    console.error("Razorpay error: RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET missing in .env");
  }
  return new Razorpay({
    key_id,
    key_secret,
  });
};

// 1. Render Checkout Form Page
module.exports.renderCheckoutForm = async (req, res, next) => {
  try {
    const { id } = req.params;
    const listing = await Listing.findById(id).populate("owner");
    if (!listing) {
      req.flash("error", "Requested hotel / listing does not exist!");
      return res.redirect("/listings");
    }
    res.render("listings/checkout.ejs", {
      listing,
      razorpayKeyId: process.env.RAZORPAY_KEY_ID || "",
    });
  } catch (err) {
    next(err);
  }
};

// 2. Place Cash on Arrival Order
module.exports.placeCashBooking = async (req, res, next) => {
  try {
    const { id } = req.params;
    const listing = await Listing.findById(id);
    if (!listing) {
      req.flash("error", "Listing not found!");
      return res.redirect("/listings");
    }

    const { checkIn, checkOut, guests, fName, lName, email, phone, address, city, state, pincode } = req.body;

    const startDate = new Date(checkIn);
    const endDate = new Date(checkOut);
    const timeDiff = endDate.getTime() - startDate.getTime();
    const nightCount = Math.max(1, Math.ceil(timeDiff / (1000 * 3600 * 24)));

    const basePrice = listing.price * nightCount;
    const gstTax = Math.round(basePrice * 0.18);
    const totalAmount = basePrice + gstTax;

    const newBooking = new Booking({
      user: req.user._id,
      listing: listing._id,
      checkIn: startDate,
      checkOut: endDate,
      guests: Number(guests) || 1,
      totalAmount,
      nightCount,
      customerDetails: {
        fName,
        lName: lName || "",
        email,
        phone,
        address,
        city,
        state,
        pincode,
      },
      paymentMethod: "Cash",
      paymentStatus: false,
      bookingStatus: "Booked",
    });

    await newBooking.save();
    req.flash("success", "Room booked successfully! Payment choice: Cash on Arrival.");
    res.redirect("/bookings/my-bookings");
  } catch (err) {
    next(err);
  }
};

// 3. Initialize Razorpay Payment Order
module.exports.placeRazorpayBooking = async (req, res, next) => {
  try {
    const { listingId, checkIn, checkOut, guests, fName, lName, email, phone, address, city, state, pincode } = req.body;
    const listing = await Listing.findById(listingId);
    if (!listing) {
      return res.status(404).json({ success: false, message: "Listing not found!" });
    }

    const startDate = new Date(checkIn);
    const endDate = new Date(checkOut);
    const timeDiff = endDate.getTime() - startDate.getTime();
    const nightCount = Math.max(1, Math.ceil(timeDiff / (1000 * 3600 * 24)));

    const basePrice = listing.price * nightCount;
    const gstTax = Math.round(basePrice * 0.18);
    const totalAmount = basePrice + gstTax;

    const newBooking = new Booking({
      user: req.user._id,
      listing: listing._id,
      checkIn: startDate,
      checkOut: endDate,
      guests: Number(guests) || 1,
      totalAmount,
      nightCount,
      customerDetails: {
        fName,
        lName: lName || "",
        email,
        phone,
        address,
        city,
        state,
        pincode,
      },
      paymentMethod: "Razorpay",
      paymentStatus: false,
      bookingStatus: "Pending",
    });

    await newBooking.save();

    const razorpayInstance = getRazorpayInstance();
    const options = {
      amount: Math.round(totalAmount * 100), // Amount in paise
      currency: "INR",
      receipt: newBooking._id.toString(),
    };

    const razorpayOrder = await razorpayInstance.orders.create(options);

    newBooking.razorpayOrderId = razorpayOrder.id;
    await newBooking.save();

    return res.status(200).json({
      success: true,
      razorpayOrder,
      bookingId: newBooking._id,
      key: process.env.RAZORPAY_KEY_ID || "",
    });
  } catch (err) {
    console.error("placeRazorpayBooking Error:", err);
    return res.status(500).json({
      success: false,
      message: err.description || err.message || "Failed to create Razorpay Order",
    });
  }
};

const crypto = require("crypto");

// 4. Verify Razorpay Payment Signature/Order Status
module.exports.verifyRazorpayBooking = async (req, res, next) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, booking_id } = req.body;

    // HMAC SHA-256 Signature Verification for Production Security
    const keySecret = process.env.RAZORPAY_KEY_SECRET ? process.env.RAZORPAY_KEY_SECRET.trim() : "";
    if (razorpay_signature && keySecret) {
      const generatedSignature = crypto
        .createHmac("sha256", keySecret)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest("hex");

      if (generatedSignature !== razorpay_signature) {
        return res.status(400).json({ success: false, message: "Invalid Razorpay payment signature!" });
      }
    }

    const razorpayInstance = getRazorpayInstance();
    const orderInfo = await razorpayInstance.orders.fetch(razorpay_order_id);

    if (orderInfo.status === "paid") {
      const targetBookingId = booking_id || orderInfo.receipt;
      await Booking.findByIdAndUpdate(targetBookingId, {
        paymentStatus: true,
        bookingStatus: "Booked",
        razorpayOrderId: razorpay_order_id,
        razorpayPaymentId: razorpay_payment_id,
      });

      req.flash("success", "Online Payment Successful! Room booking confirmed.");
      return res.status(200).json({ success: true, message: "Payment verified successfully" });
    } else {
      return res.status(400).json({ success: false, message: "Razorpay Payment status is not paid." });
    }
  } catch (err) {
    console.error("verifyRazorpayBooking Error:", err);
    return res.status(500).json({
      success: false,
      message: err.description || err.message || "Razorpay Payment verification failed",
    });
  }
};

// 5. Get User Bookings List
module.exports.getUserBookings = async (req, res, next) => {
  try {
    const bookings = await Booking.find({ user: req.user._id })
      .populate({
        path: "listing",
        populate: { path: "owner" },
      })
      .sort({ createdAt: -1 });

    res.render("bookings/index.ejs", { bookings });
  } catch (err) {
    next(err);
  }
};
