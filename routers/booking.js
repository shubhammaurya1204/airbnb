const express = require("express");
const router = express.Router({ mergeParams: true });
const wrapAsync = require("../utils/wrapAsync.js");
const { isLoggedIn } = require("../middleware.js");
const bookingController = require("../controllers/bookings.js");

// User Bookings History Page
router.get("/my-bookings", isLoggedIn, wrapAsync(bookingController.getUserBookings));

// Checkout Page Route for a specific Listing
router.get("/:id/checkout", isLoggedIn, wrapAsync(bookingController.renderCheckoutForm));

// Process Cash Booking
router.post("/:id/cash", isLoggedIn, wrapAsync(bookingController.placeCashBooking));

// Process Razorpay Order Initialization (AJAX)
router.post("/razorpay", isLoggedIn, wrapAsync(bookingController.placeRazorpayBooking));

// Verify Razorpay Payment Signature/Status (AJAX)
router.post("/verify-razorpay", isLoggedIn, wrapAsync(bookingController.verifyRazorpayBooking));

module.exports = router;
