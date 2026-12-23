const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const { MongoClient } = require('mongodb');

const app = express();
const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017';
const DB_NAME = 'answer_script_db';
const STAFF_COLLECTION = 'staff_users';
const API_PORT = process.env.API_PORT || 8000;

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false }
}));

const publicDir = path.join(__dirname);
// Serve only the logo. Serving the whole folder would expose the source code.
app.get('/static/logo.jpeg', (req, res) => res.sendFile(path.join(publicDir, 'logo.jpeg')));

// Forward uploads to the Python API, for logged-in staff only.
app.post('/api/evaluate', (req, res) => {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ detail: 'Please log in again.' });
  }
  const forward = http.request({
    host: '127.0.0.1',
    port: API_PORT,
    path: '/evaluate',
    method: 'POST',
    headers: {
      'content-type': req.headers['content-type'],
      'content-length': req.headers['content-length'],
    },
  }, (reply) => {
    res.status(reply.statusCode).type(reply.headers['content-type'] || 'application/json');
    reply.pipe(res);
  });
  forward.on('error', () => res.status(502).json({ detail: 'Evaluation service is not running (start app.py).' }));
  req.pipe(forward);
});

async function createMongoClient() {
  const client = new MongoClient(MONGO_URI);
  await client.connect();
  return client;
}

app.get('/', (req, res) => {
  if (req.session && req.session.user) {
    return res.sendFile(path.join(publicDir, 'index.html'));
  }
  res.redirect('/login.html');
});

app.get('/login.html', (req, res) => {
  if (req.session && req.session.user) {
    return res.redirect('/');
  }
  res.sendFile(path.join(publicDir, 'login.html'));
});

app.get('/login', (req, res) => {
  if (req.session && req.session.user) {
    return res.redirect('/');
  }
  res.sendFile(path.join(publicDir, 'login.html'));
});

app.get('/index.html', (req, res) => {
  if (req.session && req.session.user) {
    return res.sendFile(path.join(publicDir, 'index.html'));
  }
  res.redirect('/login.html');
});

app.get('/user', (req, res) => {
  if (req.session && req.session.user) {
    return res.json({ user: req.session.user });
  }
  res.status(401).json({ error: 'Not authenticated' });
});

app.get('/create-staff.html', (req, res) => {
  if (req.session && req.session.user) {
    return res.redirect('/');
  }
  res.sendFile(path.join(publicDir, 'create-staff.html'));
});

app.get('/create-staff', (req, res) => {
  if (req.session && req.session.user) {
    return res.redirect('/');
  }
  res.sendFile(path.join(publicDir, 'create-staff.html'));
});

app.post('/save_staff', async (req, res) => {
  const { staffid, name, email, department, phone, password } = req.body;
  if (!staffid || !name || !email || !department || !phone || !password) {
    return res.redirect('/create-staff.html?error=' + encodeURIComponent('All fields are required.'));
  }

  if (password.length < 6) {
    return res.redirect('/create-staff.html?error=' + encodeURIComponent('Password must be at least 6 characters.'));
  }

  try {
    const client = await createMongoClient();
    const db = client.db(DB_NAME);
    const staffCollection = db.collection(STAFF_COLLECTION);

    const existing = await staffCollection.findOne({ staffid });
    if (existing) {
      await client.close();
      return res.redirect('/create-staff.html?error=' + encodeURIComponent('Staff ID already exists.'));
    }

    const passwordHash = bcrypt.hashSync(password, 10);
    await staffCollection.insertOne({ staffid, name, email, department, phone, passwordHash });
    await client.close();

    return res.redirect('/login.html?message=' + encodeURIComponent('Staff account created successfully.')); 
  } catch (error) {
    console.error(error);
    return res.redirect('/create-staff.html?error=' + encodeURIComponent('Unable to save staff account.'));
  }
});

app.post('/login', async (req, res) => {
  const { userid, password, role } = req.body;
  if (role !== 'staff') {
    return res.redirect('/login.html?error=' + encodeURIComponent('Only staff users can login to this system.'));
  }

  if (!userid || !password) {
    return res.redirect('/login.html?error=' + encodeURIComponent('ID and password are required.'));
  }

  try {
    const client = await createMongoClient();
    const db = client.db(DB_NAME);
    const staffCollection = db.collection(STAFF_COLLECTION);

    const user = await staffCollection.findOne({ staffid: userid });
    if (!user) {
      await client.close();
      return res.redirect('/login.html?error=' + encodeURIComponent('Invalid staff ID or password.'));
    }

    const matches = bcrypt.compareSync(password, user.passwordHash);
    if (!matches) {
      await client.close();
      return res.redirect('/login.html?error=' + encodeURIComponent('Invalid staff ID or password.'));
    }

    req.session.user = { staffid: user.staffid, name: user.name, email: user.email };
    await client.close();
    // Redirect to index with a success message so the UI can show a brief login confirmation
    res.redirect('/?message=' + encodeURIComponent('Logged in successfully.'));
  } catch (error) {
    console.error(error);
    res.redirect('/login.html?error=' + encodeURIComponent('Login failed, please try again.'));
  }
});

app.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/login.html?message=' + encodeURIComponent('Logged out successfully.'));
  });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
