import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import routes from './routes.js';

dotenv.config();

const app = express();

// Middleware
app.use(cors({
  origin: ['http://localhost:3000', 'http://localhost:5173', 'http://localhost:5174'],
  credentials: true
}));
app.use(express.json());

// Database Connection
const connectDB = async () => {
  try {
    console.log('🔗 Connecting to MongoDB...');
    
    await mongoose.connect(process.env.MONGODB_URL);
    
    console.log('✅ MongoDB Connected Successfully!');
    
    // Log database info
    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();
    console.log('📊 Database Collections:');
    collections.forEach(collection => {
      console.log(`   - ${collection.name}`);
    });
    
  } catch (error) {
    console.error('❌ MongoDB Connection Error:', error.message);
    process.exit(1);
  }
};

// Connect to database
connectDB();

// Routes
app.use('/api', routes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected'
  });
});

// Database test endpoint
app.get('/api/test-db', async (req, res) => {
  try {
    const collections = await mongoose.connection.db.listCollections().toArray();
    
    // Get counts for each collection
    const counts = {};
    for (const collection of collections) {
      const model = mongoose.model(collection.name, new mongoose.Schema({}));
      counts[collection.name] = await model.countDocuments();
    }
    
    res.json({
      status: 'success',
      database: 'connected',
      collections: collections.map(c => c.name),
      counts
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
});

// 404 handler
app.use('/', (req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`✅ Server started on port ${PORT}`);
  console.log(`🌐 URL: http://localhost:${PORT}`);
  console.log(`🏥 Health check: http://localhost:${PORT}/api/health`);
  console.log(`🧪 Test DB: http://localhost:${PORT}/api/test-db`);
  console.log('\n📋 Available endpoints:');
  console.log(`   🔐 Auth: http://localhost:${PORT}/api/auth`);
  console.log(`   📦 Products: http://localhost:${PORT}/api/products`);
  console.log(`   ❤️  Wishlist: http://localhost:${PORT}/api/wishlist`);
  console.log(`   🛒 Cart: http://localhost:${PORT}/api/cart`);
  console.log(`   📦 Orders: http://localhost:${PORT}/api/orders`);
});