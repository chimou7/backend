// Backend/routes.js
import express from 'express';
import jwt from 'jsonwebtoken';
import User from './models/User.js';
import Product from './models/Product.js';
import Cart from './models/Cart.js';

const router = express.Router();

// ===== AUTHENTICATION MIDDLEWARE =====
const auth = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    if (!token) throw new Error();
    
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId).select('-password');
    if (!user) throw new Error();
    
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Please authenticate' });
  }
};

// ===== AUTH ROUTES =====

// Register
router.post('/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    
    // Check if user exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ error: 'User already exists' });
    }
    
    // Create user
    const user = await User.create({ name, email, password });
    
    // Create cart for user
    await Cart.create({ user: user._id });
    
    // Generate token
    const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET);
    
    res.status(201).json({ 
      user: { 
        _id: user._id, 
        name: user.name, 
        email: user.email 
      }, 
      token 
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Login
router.post('/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    // Find user
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }
    
    // Check password
    const isValid = await user.checkPassword(password);
    if (!isValid) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }
    
    // Generate token
    const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET);
    
    res.json({ 
      user: { 
        _id: user._id, 
        name: user.name, 
        email: user.email 
      }, 
      token 
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== PRODUCT ROUTES =====

// Get all products
router.get('/products', async (req, res) => {
  try {
    const products = await Product.find();
    res.json(products);
  } catch (error) {
    console.error('Get products error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get single product
router.get('/products/:id', async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }
    
    res.json(product);
  } catch (error) {
    console.error('Get product error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Create product (for testing)
router.post('/products', async (req, res) => {
  try {
    const { name, price, description, image, stock } = req.body;
    
    const product = await Product.create({
      name,
      price: parseFloat(price),
      description,
      image,
      stock: parseInt(stock) || 0
    });
    
    res.status(201).json(product);
  } catch (error) {
    console.error('Create product error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== CART ROUTES =====

// Get cart
router.get('/cart', auth, async (req, res) => {
  try {
    console.log('🛒 Getting cart for user:', req.user._id);
    
    let cart = await Cart.findOne({ user: req.user._id });
    
    if (!cart) {
      console.log('🛒 No cart found, creating new one');
      cart = await Cart.create({ 
        user: req.user._id,
        items: [],
        wishlist: [],
        orders: []
      });
    }
    
    console.log('🛒 Cart found with:', {
      items: cart.items?.length || 0,
      wishlist: cart.wishlist?.length || 0,
      orders: cart.orders?.length || 0
    });
    
    res.json(cart);
    
  } catch (error) {
    console.error('Get cart error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Add to cart - ACCEPT ANY ID TYPE
router.post('/cart/add', auth, async (req, res) => {
  try {
    const { productId, quantity = 1, productName, productPrice, productImage } = req.body;
    
    console.log('🛒 Add to cart request:', {
      userId: req.user._id,
      productId,
      productName,
      productPrice,
      productImage,
      quantity
    });
    
    // Validate required fields
    if (!productId) {
      return res.status(400).json({ error: 'Product ID is required' });
    }
    
    // Find or create cart
    let cart = await Cart.findOne({ user: req.user._id });
    if (!cart) {
      cart = await Cart.create({ 
        user: req.user._id,
        items: [],
        wishlist: [],
        orders: []
      });
      console.log('🛒 Created new cart for user');
    }
    
    // Convert productId to string for comparison
    const productIdStr = productId.toString();
    
    // Check if item already in cart
    const itemIndex = cart.items.findIndex(
      item => item.productId === productIdStr
    );
    
    if (itemIndex > -1) {
      // Update quantity
      cart.items[itemIndex].quantity += parseInt(quantity);
      console.log('🛒 Updated existing item quantity');
    } else {
      // Add new item
      cart.items.push({ 
        productId: productIdStr,
        productName: productName || 'Unknown Product',
        productPrice: productPrice || 0,
        productImage: productImage || '',
        quantity: parseInt(quantity),
        addedAt: new Date()
      });
      console.log('🛒 Added new item to cart');
    }
    
    await cart.save();
    console.log('🛒 Cart saved successfully');
    
    res.json({
      success: true,
      message: 'Added to cart',
      cart: cart
    });
    
  } catch (error) {
    console.error('❌ Add to cart error:', error);
    res.status(500).json({ 
      success: false,
      error: 'Server error',
      details: error.message 
    });
  }
});

// Remove from cart - ACCEPT ANY ID TYPE
router.delete('/cart/remove/:productId', auth, async (req, res) => {
  try {
    const { productId } = req.params;
    
    console.log('🛒 Remove from cart:', {
      userId: req.user._id,
      productId
    });
    
    const cart = await Cart.findOne({ user: req.user._id });
    if (!cart) {
      return res.status(404).json({ 
        success: false,
        error: 'Cart not found' 
      });
    }
    
    const productIdStr = productId.toString();
    
    // Filter out the item
    const initialLength = cart.items.length;
    cart.items = cart.items.filter(
      item => item.productId !== productIdStr
    );
    
    if (cart.items.length === initialLength) {
      console.log('🛒 Item not found in cart');
      return res.status(404).json({ 
        success: false,
        error: 'Item not found in cart' 
      });
    }
    
    await cart.save();
    console.log('🛒 Item removed from cart');
    
    res.json({
      success: true,
      message: 'Removed from cart',
      cart: cart
    });
    
  } catch (error) {
    console.error('❌ Remove from cart error:', error);
    res.status(500).json({ 
      success: false,
      error: 'Server error'
    });
  }
});

// ===== WISHLIST ROUTES =====

// Add to wishlist - ACCEPT ANY ID TYPE
router.post('/wishlist/add', auth, async (req, res) => {
  try {
    const { productId, productName, productPrice, productImage } = req.body;
    
    console.log('❤️ Add to wishlist request:', {
      userId: req.user._id,
      productId,
      productName,
      productPrice,
      productImage
    });
    
    // Validate required fields
    if (!productId) {
      return res.status(400).json({ 
        success: false,
        error: 'Product ID is required' 
      });
    }
    
    // Find or create cart
    let cart = await Cart.findOne({ user: req.user._id });
    if (!cart) {
      cart = await Cart.create({ 
        user: req.user._id,
        items: [],
        wishlist: [],
        orders: []
      });
      console.log('❤️ Created new cart for user');
    }
    
    const productIdStr = productId.toString();
    
    // Check if already in wishlist
    const alreadyInWishlist = cart.wishlist.some(
      item => item.productId === productIdStr
    );
    
    if (alreadyInWishlist) {
      console.log('❤️ Product already in wishlist');
      return res.json({
        success: true,
        message: 'Already in wishlist',
        cart: cart
      });
    }
    
    // Add to wishlist
    cart.wishlist.push({ 
      productId: productIdStr,
      productName: productName || 'Unknown Product',
      productPrice: productPrice || 0,
      productImage: productImage || '',
      addedAt: new Date()
    });
    
    await cart.save();
    console.log('❤️ Added to wishlist');
    
    res.json({
      success: true,
      message: 'Added to wishlist',
      cart: cart
    });
    
  } catch (error) {
    console.error('❌ Add to wishlist error:', error);
    res.status(500).json({ 
      success: false,
      error: 'Server error',
      details: error.message 
    });
  }
});

// Remove from wishlist - ACCEPT ANY ID TYPE
router.delete('/wishlist/remove/:productId', auth, async (req, res) => {
  try {
    const { productId } = req.params;
    
    console.log('❤️ Remove from wishlist:', {
      userId: req.user._id,
      productId
    });
    
    const cart = await Cart.findOne({ user: req.user._id });
    if (!cart) {
      return res.status(404).json({ 
        success: false,
        error: 'Cart not found' 
      });
    }
    
    const productIdStr = productId.toString();
    
    // Filter out the item
    const initialLength = cart.wishlist.length;
    cart.wishlist = cart.wishlist.filter(
      item => item.productId !== productIdStr
    );
    
    if (cart.wishlist.length === initialLength) {
      console.log('❤️ Item not found in wishlist');
      return res.status(404).json({ 
        success: false,
        error: 'Item not found in wishlist' 
      });
    }
    
    await cart.save();
    console.log('❤️ Removed from wishlist');
    
    res.json({
      success: true,
      message: 'Removed from wishlist',
      cart: cart
    });
    
  } catch (error) {
    console.error('❌ Remove from wishlist error:', error);
    res.status(500).json({ 
      success: false,
      error: 'Server error'
    });
  }
});

// ===== ORDER ROUTES =====

// Create order
router.post('/orders/create', auth, async (req, res) => {
  try {
    const { address } = req.body;
    
    console.log('📦 Creating order for user:', req.user._id);
    console.log('📦 Address:', address);
    
    // Validate address
    if (!address || !address.name || !address.street || !address.city || !address.country || !address.phone) {
      return res.status(400).json({ 
        success: false,
        error: 'All address fields are required: name, street, city, country, phone' 
      });
    }
    
    // Get user's cart
    let cart = await Cart.findOne({ user: req.user._id });
    
    if (!cart) {
      cart = await Cart.create({ 
        user: req.user._id,
        items: [],
        wishlist: [],
        orders: []
      });
    }
    
    console.log('📦 Cart items count:', cart.items?.length || 0);
    
    if (!cart.items || cart.items.length === 0) {
      return res.status(400).json({ 
        success: false,
        error: 'Cart is empty' 
      });
    }
    
    // Calculate total and prepare order items
    let total = 0;
    const orderItems = [];
    
    for (const item of cart.items) {
      const itemTotal = (item.productPrice || 0) * (item.quantity || 1);
      total += itemTotal;
      
      orderItems.push({
        productId: item.productId,
        productName: item.productName,
        productPrice: item.productPrice,
        productImage: item.productImage,
        quantity: item.quantity
      });
    }
    
    console.log('📦 Order total:', total);
    console.log('📦 Order items:', orderItems.length);
    
    // Create order object
    const newOrder = {
      items: orderItems,
      total: total,
      address: {
        name: address.name,
        street: address.street,
        city: address.city,
        country: address.country,
        phone: address.phone
      },
      status: 'Pending',
      createdAt: new Date()
    };
    // In your routes.js, update the orders section:

// Create order
router.post('/orders/create', auth, async (req, res) => {
  try {
    console.log('📦 [ORDER] Starting order creation for user:', req.user._id);
    
    const { address } = req.body;
    console.log('📦 [ORDER] Received address:', address);
    
    // Validate address
    if (!address) {
      console.log('❌ [ORDER] No address provided');
      return res.status(400).json({ 
        success: false,
        error: 'Address is required' 
      });
    }
    
    const requiredFields = ['name', 'street', 'city', 'country', 'phone'];
    const missingFields = requiredFields.filter(field => !address[field]);
    
    if (missingFields.length > 0) {
      console.log('❌ [ORDER] Missing address fields:', missingFields);
      return res.status(400).json({ 
        success: false,
        error: `Missing address fields: ${missingFields.join(', ')}` 
      });
    }
    
    // Get user's cart
    let cart = await Cart.findOne({ user: req.user._id });
    
    if (!cart) {
      console.log('❌ [ORDER] No cart found, creating new one');
      cart = await Cart.create({ 
        user: req.user._id,
        items: [],
        wishlist: [],
        orders: []
      });
    }
    
    console.log('📦 [ORDER] Cart items count:', cart.items.length);
    
    if (cart.items.length === 0) {
      console.log('❌ [ORDER] Cart is empty');
      return res.status(400).json({ 
        success: false,
        error: 'Cart is empty' 
      });
    }
    
    // Calculate total and prepare order items
    let total = 0;
    const orderItems = [];
    
    for (const item of cart.items) {
      console.log('📦 [ORDER] Processing item:', {
        name: item.productName,
        price: item.productPrice,
        quantity: item.quantity
      });
      
      const itemTotal = item.productPrice * item.quantity;
      total += itemTotal;
      
      orderItems.push({
        productId: item.productId,
        productName: item.productName,
        productPrice: item.productPrice,
        productImage: item.productImage,
        quantity: item.quantity
      });
    }
    
    console.log('📦 [ORDER] Calculated total:', total);
    console.log('📦 [ORDER] Order items count:', orderItems.length);
    
    // Create the order object
    const newOrder = {
      items: orderItems,
      total: total,
      address: {
        name: address.name,
        street: address.street,
        city: address.city,
        country: address.country,
        phone: address.phone
      },
      status: 'Pending'
    };
    
    console.log('📦 [ORDER] New order to save:', newOrder);
    
    // Add order to cart
    cart.orders.push(newOrder);
    
    // Clear cart items
    const itemsCount = cart.items.length;
    cart.items = [];
    
    // Save to database
    await cart.save();
    
    console.log('✅ [ORDER] Order created successfully!');
    console.log('📦 [ORDER] Cleared', itemsCount, 'items from cart');
    console.log('📦 [ORDER] Total orders now:', cart.orders.length);
    
    // Return success response
    res.status(201).json({
      success: true,
      message: 'Order placed successfully!',
      order: cart.orders[cart.orders.length - 1],
      cart: {
        items: cart.items,
        wishlist: cart.wishlist,
        ordersCount: cart.orders.length
      }
    });
    
  } catch (error) {
    console.error('❌ [ORDER] Error creating order:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to create order. Please try again.',
      details: error.message 
    });
  }
});

// Get user orders
router.get('/orders', auth, async (req, res) => {
  try {
    console.log('📦 [ORDERS] Getting orders for user:', req.user._id);
    
    const cart = await Cart.findOne({ user: req.user._id });
    
    if (!cart) {
      console.log('📦 [ORDERS] No cart found, returning empty array');
      return res.json([]);
    }
    
    console.log('📦 [ORDERS] Found', cart.orders.length, 'orders');
    
    // Sort orders by date (newest first)
    const sortedOrders = cart.orders.sort((a, b) => {
      return new Date(b.createdAt || b._id.getTimestamp()) - new Date(a.createdAt || a._id.getTimestamp());
    });
    
    res.json(sortedOrders);
    
  } catch (error) {
    console.error('❌ [ORDERS] Error fetching orders:', error);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});
    
    // Add order to cart's orders array
    cart.orders.push(newOrder);
    
    // Clear cart items
    cart.items = [];
    
    // Save to database
    await cart.save();
    
    console.log('✅ Order created successfully');
    
    // Get the last order (the one we just created)
    const createdOrder = cart.orders[cart.orders.length - 1];
    
    res.status(201).json({
      success: true,
      message: 'Order placed successfully',
      order: createdOrder
    });
    
  } catch (error) {
    console.error('❌ Order creation error:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to create order',
      details: error.message 
    });
  }
});

// Get user orders
router.get('/orders', auth, async (req, res) => {
  try {
    console.log('📦 Getting orders for user:', req.user._id);
    
    const cart = await Cart.findOne({ user: req.user._id });
    
    if (!cart || !cart.orders) {
      console.log('📦 No orders found');
      return res.json([]);
    }
    
    console.log('📦 Found orders:', cart.orders.length);
    
    res.json(cart.orders);
    
  } catch (error) {
    console.error('❌ Get orders error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;