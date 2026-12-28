const express = require("express");
const { authenticate, authorize } = require("../middlewares/auth");
const validate = require("../middlewares/validation");
const Joi = require("joi");
const orderController = require("../controllers/orders");

const router = express.Router();

const normalizePostalCode = (value) => value
  .replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
  .replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
  .replace(/\D/g, "");

// Validation schemas
const createOrderSchema = Joi.object({
  couponCode: Joi.string().optional(),
  firstName: Joi.string().trim().min(2).max(100).required(),
  lastName: Joi.string().trim().min(2).max(100).required(),
  province: Joi.string().trim().min(2).max(100).required(),
  city: Joi.string().trim().min(2).max(100).required(),
  address: Joi.string().trim().min(5).max(1000).required(),
  postalCode: Joi.string()
    .custom((value, helpers) => {
      const normalized = normalizePostalCode(value);
      if (!/^\d{10}$/.test(normalized)) {
        return helpers.message('"{{#label}}" must contain exactly 10 digits');
      }
      return normalized;
    })
    .required(),
  deliveryNotes: Joi.string().max(500).allow("").optional(),
  latitude: Joi.number().min(-90).max(90).allow(null).optional(),
  longitude: Joi.number().min(-180).max(180).allow(null).optional(),
  houseNumber: Joi.string().trim().max(30).required(),
  floor: Joi.string().trim().max(30).allow("").optional(),
  unit: Joi.string().trim().max(30).allow("").optional(),
  shippingMethod: Joi.string()
    .valid("TIPAX", "PICKUP", "BAR", "CHAPAR")
    .required(),
});

const updateOrderSchema = Joi.object({
  status: Joi.string()
    .valid("PENDING", "PAID", "SHIPPED", "DELIVERED", "CANCELLED")
    .required(),
});

// All order routes require authentication
router.use(authenticate);

// User routes
router.get("/", orderController.getOrders);
router.post("/", validate(createOrderSchema), orderController.createOrder);
router.get("/:id", orderController.getOrderById);
router.put("/:id/cancel", orderController.cancelOrder);

// Admin routes
router.get("/admin/all", authorize(["ADMIN"]), orderController.getAllOrders);
router.put(
  "/:id/status",
  authorize(["ADMIN", "OPERATOR"]),
  validate(updateOrderSchema),
  orderController.updateOrderStatus,
);
router.get("/admin/stats", authorize(["ADMIN"]), orderController.getOrderStats);

module.exports = router;
