const express = require("express");
const { authenticate } = require("../middlewares/auth");
const validate = require("../middlewares/validation");
const Joi = require("joi");
const userController = require("../controllers/users");

const router = express.Router();

const normalizePostalCode = (value) => value
  .replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
  .replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
  .replace(/\D/g, "");

// Validation schemas
const updateProfileSchema = Joi.object({
  email: Joi.string().email().allow("").optional(),
  firstName: Joi.string().trim().max(100).allow("").optional(),
  lastName: Joi.string().trim().max(100).allow("").optional(),
  province: Joi.string().trim().max(100).allow("").optional(),
  city: Joi.string().trim().max(100).allow("").optional(),
  address: Joi.string().trim().max(1000).allow("").optional(),
  postalCode: Joi.string()
    .custom((value, helpers) => {
      const normalized = normalizePostalCode(value);
      if (!/^\d{10}$/.test(normalized)) {
        return helpers.message('"{{#label}}" must contain exactly 10 digits');
      }
      return normalized;
    })
    .allow("")
    .optional(),
  deliveryNotes: Joi.string().max(500).allow("").optional(),
  latitude: Joi.number().min(-90).max(90).allow(null).optional(),
  longitude: Joi.number().min(-180).max(180).allow(null).optional(),
  houseNumber: Joi.string().trim().max(30).allow("").optional(),
  floor: Joi.string().trim().max(30).allow("").optional(),
  unit: Joi.string().trim().max(30).allow("").optional(),
});

const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().required(),
  newPassword: Joi.string().min(6).required(),
  confirmPassword: Joi.string().valid(Joi.ref("newPassword")).required(),
});

const deleteAccountSchema = Joi.object({
  password: Joi.string().required(),
});

// All user routes require authentication
router.use(authenticate);

// Profile routes
router.get("/profile", userController.getProfile);
router.put(
  "/profile",
  validate(updateProfileSchema),
  userController.updateProfile,
);
router.post(
  "/change-password",
  validate(changePasswordSchema),
  userController.changePassword,
);
router.get("/stats", userController.getUserStats);

// Order and review history
router.get("/orders", userController.getOrderHistory);
router.get("/reviews", userController.getMyReviews);

// Wishlist (placeholder)
router.get("/wishlist", userController.getFavorites);
router.post("/wishlist", userController.addToWishlist);

// Account deletion
router.delete(
  "/account",
  validate(deleteAccountSchema),
  userController.deleteAccount,
);

module.exports = router;
