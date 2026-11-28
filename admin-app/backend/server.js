import express from 'express';
import cors from 'cors';
import fs from 'fs';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST", "PUT", "DELETE"] }
});

app.use(cors());
app.use(express.json());

// Firebase Setup - checks Render's secret mount path first, falls back to local
const keyPath = fs.existsSync('/etc/secrets/firebase-key.json')
  ? '/etc/secrets/firebase-key.json'
  : './firebase-key.json';

const serviceAccount = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
initializeApp({
  credential: cert(serviceAccount)
});

const db = getFirestore();
db.settings({ ignoreUndefinedProperties: true });
console.log(`Admin Backend: Connected to Firebase Cloud! (Project: ${serviceAccount.project_id})`);

// Health check endpoint
app.get('/', (req, res) => {
  res.send('GD & Associates Admin Backend is running live!');
});

// Real-time Firestore listener: pushes new bookings saved by Port 5000 straight to Admin Frontend
let isInitialLoad = true;
db.collection('bookings').onSnapshot(
  (snapshot) => {
    if (isInitialLoad) {
      isInitialLoad = false;
      return;
    }
    snapshot.docChanges().forEach((change) => {
      if (change.type === 'added') {
        const newBooking = { ...change.doc.data(), _id: change.doc.id };
        console.log('New booking synced from Firebase:', newBooking.bookingId || newBooking._id);
        io.emit('new_booking_alert', newBooking);
      }
    });
  },
  (error) => {
    console.error('Firestore live listener error:', error);
  }
);

io.on('connection', (socket) => {
  socket.on('customer_created_booking', (bookingData) => {
    io.emit('new_booking_alert', bookingData);
  });
});

// Helper: extracts year, month, and bill number from bookingId (e.g., "GD-11-01") and bookingDate
const getBookingSortMeta = (booking) => {
  const dateObj = new Date(booking.bookingDate || booking.createdAt || 0);
  const hasValidDate = !isNaN(dateObj.getTime()) && dateObj.getTime() > 0;

  let year = hasValidDate ? dateObj.getFullYear() : 0;
  let month = hasValidDate ? dateObj.getMonth() + 1 : 0;
  let billNumber = Number.MAX_SAFE_INTEGER;

  if (typeof booking.bookingId === 'string') {
    const match = booking.bookingId.trim().match(/^GD-(\d{1,2})-(\d+)$/i);
    if (match) {
      const idMonth = parseInt(match[1], 10);
      const idSeq = parseInt(match[2], 10);
      // Handle UTC/IST midnight rollover on Jan 1 (Dec 31 UTC -> Jan 1 IST)
      if (hasValidDate && idMonth === 1 && dateObj.getUTCMonth() === 11) {
        year = dateObj.getUTCFullYear() + 1;
      }
      month = idMonth;
      billNumber = idSeq;
    }
  }

  return {
    year,
    month,
    monthKey: year * 100 + month, // e.g., 202611 (Nov), 202610 (Oct), 202609 (Sep)
    billNumber,
    timestamp: hasValidDate ? dateObj.getTime() : 0
  };
};

// Shared handler: newest month first (11 -> 10 -> 9), and 1st bill to latest inside each month
const fetchAllBookings = async (req, res) => {
  try {
    const snapshot = await db.collection('bookings').get();
    const allBookings = snapshot.docs.map((doc) => ({
      ...doc.data(),
      _id: doc.id
    }));

    allBookings.sort((a, b) => {
      const metaA = getBookingSortMeta(a);
      const metaB = getBookingSortMeta(b);

      // 1. Most recent month on top (e.g., 202611 before 202610)
      if (metaB.monthKey !== metaA.monthKey) {
        return metaB.monthKey - metaA.monthKey;
      }

      // 2. Inside each month, 1st bill (01) up to the latest bill
      if (metaA.billNumber !== metaB.billNumber) {
        return metaA.billNumber - metaB.billNumber;
      }

      // 3. Tie-breaker if two bookings share the same bill number
      return metaA.timestamp - metaB.timestamp;
    });

    res.status(200).json(allBookings);
  } catch (error) {
    console.error('Fetch bookings error:', error);
    res.status(500).json({ error: 'Failed to fetch bookings' });
  }
};

// GET: Fetch all bookings for the admin dashboard (supports both route paths)
app.get('/api/admin/bookings', fetchAllBookings);
app.get('/api/bookings', fetchAllBookings);

// PUT: Update booking status (e.g., Confirm Advance Paid, Process Return, Clear Dues)
app.put('/api/bookings/:id', async (req, res) => {
  try {
    const bookingId = req.params.id;
    const updateData = req.body;

    const docRef = db.collection('bookings').doc(bookingId);
    const doc = await docRef.get();

    if (!doc.exists) {
      return res.status(404).json({ success: false, error: 'Booking not found' });
    }

    // Update the document in Firestore
    await docRef.update(updateData);

    const updatedDoc = await docRef.get();
    res.status(200).json({
      success: true,
      data: { ...updatedDoc.data(), _id: updatedDoc.id }
    });
  } catch (error) {
    console.error('Update error:', error);
    res.status(500).json({ success: false, error: 'Failed to update booking' });
  }
});

// Dynamic Port Binding for Render
const PORT = process.env.PORT || 5001;
server.listen(PORT, '0.0.0.0', () => console.log(`Admin Backend running on Port ${PORT}`));