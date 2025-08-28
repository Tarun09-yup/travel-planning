import express from "express";
import axios from "axios";
import cors from "cors";
import crypto from "crypto";
import dotenv from "dotenv";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// Load Hotelbeds credentials from .env
const API_KEY = process.env.VITE_HOTELBEDS_API_KEY;
const SECRET = process.env.VITE_HOTELBEDS_SECRET;

// Mock hotel data for testing when API fails
const mockHotels = {
  hotels: {
    hotels: [
      {
        code: "MOCK001",
        name: { content: "Test Hotel 1" },
        address: { content: "123 Test Street, Test City" },
        latitude: 40.7128,
        longitude: -74.0060,
        categoryName: { content: "4 stars" },
        minRate: 120,
        currency: "EUR"
      },
      {
        code: "MOCK002",
        name: { content: "Test Hotel 2" },
        address: { content: "456 Demo Avenue, Demo City" },
        latitude: 40.7589,
        longitude: -73.9851,
        categoryName: { content: "3 stars" },
        minRate: 95,
        currency: "EUR"
      }
    ]
  }
};

app.get("/api/hotels", async (req, res) => {
  try {
    const { latitude, longitude, checkIn, checkOut, rooms, adults } = req.query;

    console.log("Received hotel request with params:", {
      latitude, longitude, checkIn, checkOut, rooms, adults
    });

    // Validate required parameters
    if (!latitude || !longitude || !checkIn || !checkOut) {
      console.error("Missing required parameters");
      return res.status(400).json({ 
        error: "Missing required parameters: latitude, longitude, checkIn, checkOut" 
      });
    }

    // Check if we have API credentials
    if (!API_KEY || !SECRET) {
      console.warn("Missing Hotelbeds API credentials, using mock data");
      return res.json(mockHotels);
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const signature = crypto
      .createHash("sha256")
      .update(API_KEY + SECRET + timestamp)
      .digest("hex");

    // Build occupancy structure for Hotelbeds API
    const occupancyRooms = [];
    const numRooms = parseInt(rooms) || 1;
    const numAdults = parseInt(adults) || 2;
    
    for (let i = 0; i < numRooms; i++) {
      occupancyRooms.push({
        adults: Math.floor(numAdults / numRooms),
        children: 0
      });
    }

    // If there are remaining adults, add them to the first room
    const remainingAdults = numAdults % numRooms;
    if (remainingAdults > 0) {
      occupancyRooms[0].adults += remainingAdults;
    }

    const requestData = {
      stay: {
        checkIn: checkIn,
        checkOut: checkOut
      },
      occupancies: occupancyRooms,
      geolocation: {
        latitude: parseFloat(latitude),
        longitude: parseFloat(longitude),
        radius: 20,
        unit: "km"
      }
    };

    console.log("Making Hotelbeds API request...");
    console.log("Request data:", JSON.stringify(requestData, null, 2));

    const response = await axios.post(
      "https://api.test.hotelbeds.com/hotel-api/1.0/hotels",
      requestData,
      {
        headers: {
          "Api-key": API_KEY,
          "X-Signature": signature,
          "Accept": "application/json",
          "Accept-Encoding": "gzip",
          "Content-Type": "application/json"
        },
        timeout: 15000 // 15 second timeout
      }
    );

    console.log("Hotelbeds API response received successfully");
    res.json(response.data);

  } catch (error) {
    console.error("Hotelbeds API error details:", {
      message: error.message,
      status: error.response?.status,
      statusText: error.response?.statusText,
      data: error.response?.data,
      url: error.config?.url,
      method: error.config?.method
    });

    // If it's a credentials issue or API is down, return mock data
    if (!API_KEY || !SECRET || error.response?.status === 401 || error.response?.status === 403) {
      console.warn("API credentials issue or unauthorized, returning mock data");
      return res.json(mockHotels);
    }

    // If it's a network/timeout issue, return mock data
    if (error.code === 'ECONNABORTED' || error.code === 'ENOTFOUND' || !error.response) {
      console.warn("Network/timeout issue, returning mock data");
      return res.json(mockHotels);
    }

    // Return more specific error information
    const statusCode = error.response?.status || 500;
    const errorMessage = error.response?.data?.error?.message || 
                        error.response?.data?.message || 
                        error.message || 
                        "Failed to fetch hotels";

    res.status(statusCode).json({ 
      error: errorMessage,
      details: error.response?.data || null
    });
  }
});

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({ 
    status: "OK", 
    timestamp: new Date().toISOString(),
    hasCredentials: !!(API_KEY && SECRET),
    apiKey: API_KEY ? `${API_KEY.substring(0, 4)}...` : 'missing',
    secret: SECRET ? `${SECRET.substring(0, 4)}...` : 'missing'
  });
});

// Test endpoint
app.get("/test", (req, res) => {
  res.json({ 
    message: "Server is working!",
    timestamp: new Date().toISOString()
  });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Backend running on http://localhost:${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);
  console.log(`🔧 Test endpoint: http://localhost:${PORT}/test`);
  console.log(`🔑 API Key present: ${!!API_KEY}`);
  console.log(`🔐 Secret present: ${!!SECRET}`);
  
  if (!API_KEY || !SECRET) {
    console.warn("⚠️  Warning: Missing Hotelbeds credentials. Will use mock data.");
  }
});