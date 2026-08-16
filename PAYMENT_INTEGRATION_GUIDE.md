# Complete MERN Stack Payment Integration Architecture & Implementation Guide (Razorpay & Cash on Delivery)

> **Document Purpose**: This comprehensive reference manual documents the complete end-to-end payment integration architecture implemented in the OneCart project. It is specifically structured so that an AI Coding Agent or Developer can read this document and replicate the exact payment flow, backend APIs, database models, and frontend checkout interfaces in any other MERN stack application.

---

## Table of Contents
1. [Overview & Supported Payment Methods](#1-overview--supported-payment-methods)
2. [Architecture & System Flow Diagrams](#2-architecture--system-flow-diagrams)
3. [Environment Configuration & Dependencies](#3-environment-configuration--dependencies)
4. [Database Schema (`orderModel.js`)](#4-database-schema-ordermodeljs)
5. [Backend Implementation Blueprint](#5-backend-implementation-blueprint)
   - [Authentication Middleware (`isAuth.js`)](#authentication-middleware-isauthjs)
   - [Order Controller (`orderController.js`)](#order-controller-ordercontrollerjs)
   - [Express Order Routes (`orderRoutes.js`)](#express-order-routes-orderroutesjs)
   - [Server Entry Point Integration (`index.js`)](#server-entry-point-integration-indexjs)
6. [Frontend Implementation Blueprint](#6-frontend-implementation-blueprint)
   - [Razorpay Script SDK Load (`index.html`)](#razorpay-script-sdk-load-indexhtml)
   - [Checkout Component (`PlaceOrder.jsx`)](#checkout-component-placeorderjsx)
   - [User Orders Page (`Order.jsx`)](#user-orders-page-orderjsx)
7. [Admin Dashboard Implementation (`Orders.jsx`)](#7-admin-dashboard-implementation-ordersjsx)
8. [Step-by-Step AI Re-creation Blueprint for Other Projects](#8-step-by-step-ai-re-creation-blueprint-for-other-projects)
9. [Production Security & Enhancement Recommendations](#9-production-security--enhancement-recommendations)

---

## 1. Overview & Supported Payment Methods

The application supports a dual payment strategy:
1. **Cash on Delivery (COD)**:
   - Orders are registered immediately in MongoDB with `paymentMethod: 'COD'` and `payment: false`.
   - The user's server-side cart (`cartData`) is cleared immediately upon order placement.
   - The user is redirected to `/order`.
2. **Online Payment (Razorpay - Cards, UPI, NetBanking, Wallets)**:
   - **Step 1 (Order Initialization)**: An order record is saved in MongoDB with `paymentMethod: 'Razorpay'` and `payment: false`.
   - **Step 2 (Razorpay Order Generation)**: The backend calls `razorpayInstance.orders.create({ amount: amount * 100, currency: 'INR', receipt: newOrder._id })` converting the total amount to paise (1 INR = 100 Paise).
   - **Step 3 (Client Checkout Modal)**: The frontend receives the Razorpay order object and launches the interactive `window.Razorpay` popup modal.
   - **Step 4 (Verification Endpoint)**: Upon payment completion, Razorpay returns transaction details (`razorpay_order_id`, `razorpay_payment_id`, `razorpay_signature`). The client submits `razorpay_order_id` to `/api/order/verifyrazorpay`.
   - **Step 5 (Server Verification & Cart Reset)**: The backend fetches the order details using `razorpayInstance.orders.fetch(razorpay_order_id)`. If `orderInfo.status === 'paid'`, the MongoDB order record is updated to `payment: true` (located via `orderInfo.receipt`) and the user's cart is wiped.

---

## 2. Architecture & System Flow Diagrams

### Cash on Delivery (COD) Flow
```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Frontend
    participant Backend API
    participant MongoDB

    User->>Frontend: Selects COD & clicks "CONFIRM ORDER"
    Frontend->>Backend API: POST /api/order/placeorder (items, amount, address) [with JWT Cookie/Header]
    Backend API->>MongoDB: Save new Order (paymentMethod: 'COD', payment: false)
    Backend API->>MongoDB: Clear User cartData ({})
    Backend API-->>Frontend: 201 Created { message: "Order Place" }
    Frontend->>User: Toast Success & Navigate to /order
```

### Razorpay Online Payment Flow
```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Frontend
    participant Backend API
    participant Razorpay Server
    participant MongoDB

    User->>Frontend: Selects Razorpay & clicks "CONFIRM ORDER"
    Frontend->>Backend API: POST /api/order/razorpay (items, amount, address)
    Backend API->>MongoDB: Save pending Order (paymentMethod: 'Razorpay', payment: false)
    Backend API->>Razorpay Server: razorpayInstance.orders.create({ amount in paise, receipt: order._id })
    Razorpay Server-->>Backend API: Returns Razorpay Order Object (id, amount, receipt)
    Backend API-->>Frontend: 200 OK (Razorpay Order Object)
    Frontend->>User: Opens Razorpay Checkout Modal (window.Razorpay)
    User->>Razorpay Server: Completes Payment (UPI / Card / NetBanking)
    Razorpay Server-->>Frontend: Returns Response (razorpay_order_id, payment_id, signature)
    Frontend->>Backend API: POST /api/order/verifyrazorpay { razorpay_order_id }
    Backend API->>Razorpay Server: razorpayInstance.orders.fetch(razorpay_order_id)
    Razorpay Server-->>Backend API: Returns Order Info (status: "paid", receipt: order._id)
    Backend API->>MongoDB: Update Order (payment: true)
    Backend API->>MongoDB: Clear User cartData ({})
    Backend API-->>Frontend: 200 OK { message: "Payment Successful" }
    Frontend->>User: Toast Success & Navigate to /order
```

---

## 3. Environment Configuration & Dependencies

### Backend Dependencies (`package.json`)
- `express`
- `mongoose`
- `razorpay`
- `dotenv`
- `jsonwebtoken`
- `cookie-parser`
- `cors`

### Backend `.env` Template
```env
PORT=8000
MONGODB_URL=mongodb+srv://<username>:<password>@cluster.mongodb.net/onecart
JWT_SECRET=your_jwt_secret_key_here
RAZORPAY_KEY_ID=rzp_test_XXXXXXXXXXXXXX
RAZORPAY_KEY_SECRET=XXXXXXXXXXXXXXXXXXXXXXXX
CLIENT_URL=http://localhost:5173
ADMIN_URL=http://localhost:5174
```

### Frontend `.env` Template
```env
VITE_BACKEND_URL=http://localhost:8000
VITE_RAZORPAY_KEY_ID=rzp_test_XXXXXXXXXXXXXX
```

---

## 4. Database Schema (`orderModel.js`)

File path: `backend/model/orderModel.js`

```javascript
import mongoose from "mongoose";

const orderSchema = new mongoose.Schema({
    userId: {
        type: String,
        required: true
    },
    items: {
        type: Array,
        required: true
    },
    amount: {
        type: Number,
        required: true
    },
    address: {
        type: Object,
        required: true
    },
    status: {
        type: String,
        required: true,
        default: 'Order Placed'
    },
    paymentMethod: {
        type: String,
        required: true
    },
    payment: {
        type: Boolean,
        required: true,
        default: false
    },
    date: {
        type: Number,
        required: true
    }
}, { timestamps: true });

const Order = mongoose.model('Order', orderSchema);

export default Order;
```

---

## 5. Backend Implementation Blueprint

### Authentication Middleware (`isAuth.js`)
File path: `backend/middleware/isAuth.js`

```javascript
import jwt from 'jsonwebtoken';

const isAuth = async (req, res, next) => {
    try {
        let token = req.cookies?.token || req.headers?.token || req.headers?.authorization?.split(' ')[1];
        
        if (!token) {
            return res.status(401).json({ message: "Unauthenticated: Access denied. Please log in.", success: false });
        }

        let verifyToken = jwt.verify(token, process.env.JWT_SECRET);

        if (!verifyToken || !verifyToken.userId) {
            return res.status(401).json({ message: "Unauthenticated: Invalid or expired token.", success: false });
        }

        req.userId = verifyToken.userId;
        next();

    } catch (error) {
        console.log("isAuth error:", error.message);
        return res.status(401).json({ message: "Unauthenticated: Invalid or expired token.", success: false });
    }
};

export default isAuth;
```

### Order Controller (`orderController.js`)
File path: `backend/controller/orderController.js`

```javascript
import Order from "../model/orderModel.js";
import User from "../model/userModel.js";
import razorpay from 'razorpay';
import dotenv from 'dotenv';
dotenv.config();

const currency = 'inr';

// Helper function to instantiate Razorpay safely
const getRazorpayInstance = () => {
    const key_id = process.env.RAZORPAY_KEY_ID ? process.env.RAZORPAY_KEY_ID.trim() : '';
    const key_secret = process.env.RAZORPAY_KEY_SECRET ? process.env.RAZORPAY_KEY_SECRET.trim() : '';
    if (!key_id || !key_secret) {
        console.error("Razorpay error: RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is missing in .env");
    }
    return new razorpay({
        key_id,
        key_secret
    });
};

// 1. Place Cash on Delivery (COD) Order
export const placeOrder = async (req, res) => {
    try {
        const { items, amount, address } = req.body;
        const userId = req.userId;
        const orderData = {
            items,
            amount,
            userId,
            address,
            paymentMethod: 'COD',
            payment: false,
            date: Date.now()
        };

        const newOrder = new Order(orderData);
        await newOrder.save();

        // Clear user cart upon successful COD order
        await User.findByIdAndUpdate(userId, { cartData: {} });

        return res.status(201).json({ message: 'Order Place' });
    } catch (error) {
        console.log(error);
        res.status(500).json({ message: 'Order Place error' });
    }
};

// 2. Initialize Razorpay Order
export const placeOrderRazorpay = async (req, res) => {
    try {
        const { items, amount, address } = req.body;
        const userId = req.userId;
        const orderData = {
            items,
            amount,
            userId,
            address,
            paymentMethod: 'Razorpay',
            payment: false,
            date: Date.now()
        };

        const newOrder = new Order(orderData);
        await newOrder.save();

        const options = {
            amount: amount * 100, // Convert currency to minimum fractional unit (Paise)
            currency: currency.toUpperCase(),
            receipt: newOrder._id.toString() // Pass MongoDB Order ID as receipt reference
        };

        const razorpayInstance = getRazorpayInstance();
        const order = await razorpayInstance.orders.create(options);
        return res.status(200).json(order);
    } catch (error) {
        console.log("placeOrderRazorpay error:", error);
        return res.status(500).json({ message: error.description || error.message || "Razorpay Order creation failed" });
    }
};

// 3. Verify Razorpay Payment
export const verifyRazorpay = async (req, res) => {
    try {
        const userId = req.userId;
        const { razorpay_order_id } = req.body;
        const razorpayInstance = getRazorpayInstance();
        
        // Fetch order details directly from Razorpay SDK
        const orderInfo = await razorpayInstance.orders.fetch(razorpay_order_id);
        
        if (orderInfo.status === 'paid') {
            // Update Mongo order using the stored receipt reference (_id)
            await Order.findByIdAndUpdate(orderInfo.receipt, { payment: true });
            await User.findByIdAndUpdate(userId, { cartData: {} });
            return res.status(200).json({ message: 'Payment Successful' });
        } else {
            return res.status(400).json({ message: 'Payment Failed' });
        }
    } catch (error) {
        console.log("verifyRazorpay error:", error);
        return res.status(500).json({ message: error.description || error.message || "Verification failed" });
    }
};

// 4. Fetch User Orders History
export const userOrders = async (req, res) => {
    try {
        const userId = req.userId;
        const orders = await Order.find({ userId });
        return res.status(200).json(orders);
    } catch (error) {
        console.log(error);
        return res.status(500).json({ message: "userOrders error" });
    }
};

// 5. Admin: List All Store Orders
export const allOrders = async (req, res) => {
    try {
        const orders = await Order.find({});
        return res.status(200).json(orders);
    } catch (error) {
        console.log(error);
        return res.status(500).json({ message: "adminAllOrders error" });
    }
};

// 6. Admin: Update Order Fulfillment Status
export const updateStatus = async (req, res) => {
    try {
        const { orderId, status } = req.body;
        await Order.findByIdAndUpdate(orderId, { status });
        return res.status(201).json({ message: 'Status Updated' });
    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};
```

### Express Order Routes (`orderRoutes.js`)
File path: `backend/routes/orderRoutes.js`

```javascript
import express from 'express';
import isAuth from '../middleware/isAuth.js';
import adminAuth from '../middleware/adminAuth.js';
import { 
    allOrders, 
    placeOrder, 
    placeOrderRazorpay, 
    updateStatus, 
    userOrders, 
    verifyRazorpay 
} from '../controller/orderController.js';

const orderRoutes = express.Router();

// User Routes
orderRoutes.post("/placeorder", isAuth, placeOrder);
orderRoutes.post("/razorpay", isAuth, placeOrderRazorpay);
orderRoutes.post("/userorder", isAuth, userOrders);
orderRoutes.post("/verifyrazorpay", isAuth, verifyRazorpay);

// Admin Routes
orderRoutes.post("/list", adminAuth, allOrders);
orderRoutes.post("/status", adminAuth, updateStatus);

export default orderRoutes;
```

### Server Entry Point Integration (`index.js`)
File path: `backend/index.js` snippet

```javascript
import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import orderRoutes from './routes/orderRoutes.js';

const app = express();

app.use(express.json());
app.use(cookieParser());
app.use(cors({ origin: [process.env.CLIENT_URL, process.env.ADMIN_URL], credentials: true }));

app.use("/api/order", orderRoutes);
```

---

## 6. Frontend Implementation Blueprint

### Razorpay Script SDK Load (`index.html`)
File path: `frontend/index.html`

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Store Title</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
    <!-- Load Official Razorpay Checkout Script -->
    <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
  </body>
</html>
```

### Checkout Component (`PlaceOrder.jsx`)
File path: `frontend/src/pages/PlaceOrder.jsx`

```jsx
import React, { useContext, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'react-toastify';
import { shopDataContext } from '../context/ShopContext';
import { authDataContext } from '../context/AuthContext';

function PlaceOrder() {
  const [method, setMethod] = useState('cod'); // Default selection: 'cod' or 'razorpay'
  const navigate = useNavigate();
  const { cartItem, setCartItem, getCartAmount, delivery_fee, products } = useContext(shopDataContext) || {};
  const { serverUrl } = useContext(authDataContext) || {};
  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    street: '',
    city: '',
    state: '',
    pinCode: '',
    country: '',
    phone: ''
  });

  const onChangeHandler = (e) => {
    const { name, value } = e.target;
    setFormData(data => ({ ...data, [name]: value }));
  };

  // Razorpay SDK Trigger Function
  const initPay = (order) => {
    const options = {
      key: import.meta.env.VITE_RAZORPAY_KEY_ID,
      amount: order.amount,
      currency: order.currency,
      name: 'Order Payment',
      description: 'Transaction Payment',
      order_id: order.id,
      receipt: order.receipt,
      handler: async (response) => {
        try {
          // Response payload includes razorpay_order_id, razorpay_payment_id, razorpay_signature
          const { data } = await axios.post(`${serverUrl}/api/order/verifyrazorpay`, response, { withCredentials: true });
          if (data) {
            toast.success("Order Placed Successfully!");
            if (setCartItem) setCartItem({});
            navigate("/order");
          }
        } catch (error) {
          console.log(error);
          toast.error("Payment Verification Failed");
        }
      }
    };
    const rzp = new window.Razorpay(options);
    rzp.open();
  };

  const onSubmitHandler = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      // Build order items array from cart state
      let orderItems = [];
      for (const items in cartItem) {
        for (const item in cartItem[items]) {
          if (cartItem[items][item] > 0) {
            const itemInfo = structuredClone(products.find(product => product._id === items));
            if (itemInfo) {
              itemInfo.size = item;
              itemInfo.quantity = cartItem[items][item];
              orderItems.push(itemInfo);
            }
          }
        }
      }

      if (orderItems.length === 0) {
        toast.error("Your cart is empty!");
        setLoading(false);
        return;
      }

      const orderData = {
        address: formData,
        items: orderItems,
        amount: getCartAmount() + delivery_fee
      };

      switch (method) {
        case 'cod':
          const result = await axios.post(`${serverUrl}/api/order/placeorder`, orderData, { withCredentials: true });
          if (result.data) {
            if (setCartItem) setCartItem({});
            toast.success("Order Placed Successfully!");
            navigate("/order");
          } else {
            toast.error("Order Placement Failed");
          }
          setLoading(false);
          break;

        case 'razorpay':
          const resultRazorpay = await axios.post(`${serverUrl}/api/order/razorpay`, orderData, { withCredentials: true });
          if (resultRazorpay.data) {
            initPay(resultRazorpay.data);
          }
          setLoading(false);
          break;

        default:
          setLoading(false);
          break;
      }
    } catch (error) {
      console.log(error);
      toast.error(error.response?.data?.message || "Order placement failed");
      setLoading(false);
    }
  };

  return (
    <form onSubmit={onSubmitHandler}>
      {/* Address Fields */}
      <input type="text" name="firstName" value={formData.firstName} onChange={onChangeHandler} required />
      <input type="text" name="lastName" value={formData.lastName} onChange={onChangeHandler} required />
      <input type="email" name="email" value={formData.email} onChange={onChangeHandler} required />
      <input type="text" name="street" value={formData.street} onChange={onChangeHandler} required />
      <input type="text" name="city" value={formData.city} onChange={onChangeHandler} required />
      <input type="text" name="state" value={formData.state} onChange={onChangeHandler} required />
      <input type="text" name="pinCode" value={formData.pinCode} onChange={onChangeHandler} required />
      <input type="text" name="country" value={formData.country} onChange={onChangeHandler} required />
      <input type="text" name="phone" value={formData.phone} onChange={onChangeHandler} required />

      {/* Payment Selection Options */}
      <div onClick={() => setMethod('razorpay')}>Online Payment (Razorpay)</div>
      <div onClick={() => setMethod('cod')}>Cash on Delivery</div>

      <button type="submit" disabled={loading}>
        {loading ? "Processing..." : "CONFIRM ORDER"}
      </button>
    </form>
  );
}

export default PlaceOrder;
```

### User Orders Page (`Order.jsx`)
File path: `frontend/src/pages/Order.jsx`

```jsx
import React, { useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { shopDataContext } from '../context/ShopContext';
import { authDataContext } from '../context/AuthContext';

function Order() {
  const [orderData, setOrderData] = useState([]);
  const [loading, setLoading] = useState(true);
  const { currency } = useContext(shopDataContext) || {};
  const { serverUrl } = useContext(authDataContext) || {};

  const loadOrderData = async () => {
    try {
      setLoading(true);
      const result = await axios.post(`${serverUrl}/api/order/userorder`, {}, { withCredentials: true });
      if (result.data) {
        let allOrdersItem = [];
        result.data.forEach((order) => {
          if (Array.isArray(order.items)) {
            order.items.forEach((item) => {
              allOrdersItem.push({
                ...item,
                status: order.status || 'Order Placed',
                payment: order.payment,
                paymentMethod: order.paymentMethod,
                date: order.date
              });
            });
          }
        });
        setOrderData(allOrdersItem.reverse());
      }
    } catch (error) {
      console.log("Load order error:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrderData();
  }, []);

  return (
    <div>
      <h2>My Orders</h2>
      {orderData.map((item, index) => (
        <div key={index}>
          <img src={item.image1} alt={item.name} />
          <p>{item.name} - Qty: {item.quantity} - Size: {item.size}</p>
          <p>Price: {currency}{item.price}</p>
          <p>Method: {item.paymentMethod} | Status: {item.status}</p>
        </div>
      ))}
    </div>
  );
}

export default Order;
```

---

## 7. Admin Dashboard Implementation (`Orders.jsx`)

File path: `admin/src/pages/Orders.jsx`

```jsx
import React, { useState, useContext, useEffect } from 'react';
import axios from 'axios';
import { authDataContext } from '../context/AuthContext';

function Orders() {
  const [orders, setOrders] = useState([]);
  const { serverUrl } = useContext(authDataContext) || {};

  const fetchAllOrders = async () => {
    try {
      const result = await axios.post(`${serverUrl}/api/order/list`, {}, { withCredentials: true });
      if (result.data) {
        setOrders(result.data.reverse());
      }
    } catch (error) {
      console.log(error);
    }
  };

  const statusHandler = async (e, orderId) => {
    const newStatus = e.target.value;
    try {
      const result = await axios.post(`${serverUrl}/api/order/status`, { orderId, status: newStatus }, { withCredentials: true });
      if (result.data) {
        fetchAllOrders();
      }
    } catch (error) {
      console.log(error);
    }
  };

  useEffect(() => {
    fetchAllOrders();
  }, []);

  return (
    <div>
      <h1>Customer Orders Management</h1>
      {orders.map((order, index) => (
        <div key={index}>
          <p>Customer: {order.address?.firstName} {order.address?.lastName}</p>
          <p>Amount: ₹{order.amount} | Method: {order.paymentMethod} | Payment Status: {order.payment ? 'Completed' : 'Pending'}</p>
          <select value={order.status} onChange={(e) => statusHandler(e, order._id)}>
            <option value="Order Placed">Order Placed</option>
            <option value="Packing">Packing</option>
            <option value="Shipped">Shipped</option>
            <option value="Out for delivery">Out for delivery</option>
            <option value="Delivered">Delivered</option>
          </select>
        </div>
      ))}
    </div>
  );
}

export default Orders;
```

---

## 8. Step-by-Step AI Re-creation Blueprint for Other Projects

If an AI Agent is instructed to add payment capabilities to a new repository using this design, follow these exact prompt/code creation instructions:

1. **Install Required Packages**:
   `npm install razorpay dotenv express mongoose jsonwebtoken cookie-parser cors`
2. **Environment Variables**:
   Add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` to backend `.env`. Add `VITE_RAZORPAY_KEY_ID` to frontend `.env`.
3. **Database Schema**:
   Create `Order` model in MongoDB containing `userId`, `items`, `amount`, `address`, `status`, `paymentMethod`, `payment` (boolean), and `date`.
4. **Backend Controller**:
   - Implement `placeOrder` (for COD): save order -> clear cart -> return 201.
   - Implement `placeOrderRazorpay`: save pending order -> instantiate Razorpay (`new razorpay({ key_id, key_secret })`) -> call `razorpayInstance.orders.create({ amount: amount * 100, currency: 'INR', receipt: order._id })` -> return created Razorpay order object.
   - Implement `verifyRazorpay`: receive `razorpay_order_id` -> call `razorpayInstance.orders.fetch(razorpay_order_id)` -> check `if (orderInfo.status === 'paid')` -> set `payment: true` on `orderInfo.receipt` Mongo order -> clear cart.
5. **Frontend Script & Component**:
   - Inject `<script src="https://checkout.razorpay.com/v1/checkout.js"></script>` into `index.html`.
   - In checkout page, submit form to `/api/order/razorpay`. Open `window.Razorpay` with `order.id`, `order.amount`, `order.currency`, `order.receipt` and client handler sending `response` to `/api/order/verifyrazorpay`.

---

## 9. Production Security & Enhancement Recommendations

While the current implementation works seamlessly, the following enhancements are recommended for enterprise production readiness:

1. **HMAC SHA256 Webhook Verification (`razorpay_signature`)**:
   - Currently, verification relies on `razorpayInstance.orders.fetch(razorpay_order_id)`.
   - **Best Practice**: In addition to order status check, calculate the expected signature using Crypto HMAC SHA256:
     ```javascript
     import crypto from 'crypto';
     const body = razorpay_order_id + "|" + razorpay_payment_id;
     const expectedSignature = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
                                     .update(body.toString())
                                     .digest('hex');
     const isSignatureValid = expectedSignature === razorpay_signature;
     ```
2. **Asynchronous Razorpay Webhooks**:
   - If a user closes their browser before returning to the frontend `handler`, the order status in DB might remain `payment: false`.
   - **Solution**: Implement a Razorpay Webhook endpoint (`POST /api/order/webhook`) handling `payment.captured` events to update Mongo asynchronously.
3. **Database Transactions**:
   - Use Mongoose `startSession()` and `session.withTransaction()` so that order creation and cart clearing occur atomically.
