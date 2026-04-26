// app.js
// Simple CodeCraftHub API - Node.js + Express
// Requirements satisfied:
// - CRUD operations for courses
// - Data stored in courses.json
// - Endpoints: POST /api/courses, GET /api/courses, GET /api/courses/:id,
//   PUT /api/courses/:id, DELETE /api/courses/:id
// - New endpoint: GET /api/courses/stats
// - Course fields: id (auto), name, description, target_date, status, created_at
// - Validation and robust error handling
// - Automatically creates courses.json if missing
// - Server runs on port 5000

const express = require('express');
const fs = require('fs').promises;
const path = require('path');

const app = express();
app.use(express.json());

// Path to the JSON file that acts as our simple database
const DATA_FILE = path.join(__dirname, 'courses.json');

// Ensure the data file exists; if not, create it with an empty array
async function ensureDataFile() {
  try {
    await fs.access(DATA_FILE);
  } catch (err) {
    // File does not exist yet; create with an empty array
    await fs.writeFile(DATA_FILE, '[]', 'utf8');
  }
}

// Read all courses from the JSON file
async function readAllCourses() {
  try {
    const content = await fs.readFile(DATA_FILE, 'utf8');
    // If the file has content but is not valid JSON, catch below
    return JSON.parse(content);
  } catch (err) {
    // If file is missing or corrupted, reset to empty array
    if (err.code === 'ENOENT') {
      await fs.writeFile(DATA_FILE, '[]', 'utf8');
      return [];
    }
    // For JSON parse errors or other IO issues, attempt recovery
    try {
      await fs.writeFile(DATA_FILE, '[]', 'utf8');
    } catch (_) {
      // ignore
    }
    return [];
  }
}

// Write the full courses array to the JSON file
async function writeAllCourses(data) {
  await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}

// Helpers for validation
const ALLOWED_STATUSES = ['Not Started', 'In Progress', 'Completed'];
function isValidStatus(status) {
  return ALLOWED_STATUSES.includes(status);
}

function isValidDate(targetDate) {
  // Expecting YYYY-MM-DD
  return /^\d{4}-\d{2}-\d{2}$/.test(targetDate);
}

// Generate a new auto-incremented id based on existing records
function generateId(courses) {
  const max = courses.reduce((m, c) => (c.id > m ? c.id : m), 0);
  return max + 1;
}

// Router for /api/courses
const router = express.Router();

// GET /api/courses - Get all courses
router.get('/', async (req, res) => {
  try {
    const courses = await readAllCourses();
    res.json(courses);
  } catch (err) {
    console.error('Error reading courses:', err);
    res.status(500).json({ error: 'Failed to read courses' });
  }
});

// GET /api/courses/:id - Get a specific course
router.get('/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Invalid course id' });
    }
    const courses = await readAllCourses();
    const course = courses.find(c => c.id === id);
    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }
    res.json(course);
  } catch (err) {
    console.error('Error fetching course:', err);
    res.status(500).json({ error: 'Failed to fetch course' });
  }
});

// POST /api/courses - Add a new course
router.post('/', async (req, res) => {
  try {
    const { name, description, target_date, status } = req.body;

    // Validate required fields
    if (!name || !description || !target_date || !status) {
      return res.status(400).json({ error: 'Missing required fields: name, description, target_date, status' });
    }

    // Validate date format
    if (!isValidDate(target_date)) {
      return res.status(400).json({ error: 'target_date must be in YYYY-MM-DD format' });
    }

    // Validate status value
    if (!isValidStatus(status)) {
      return res.status(400).json({ error: `Invalid status. Allowed values: ${ALLOWED_STATUSES.join(', ')}` });
    }

    const courses = await readAllCourses();
    const newCourse = {
      id: generateId(courses),
      name,
      description,
      target_date,
      status,
      created_at: new Date().toISOString()
    };

    courses.push(newCourse);
    await writeAllCourses(courses);

    res.status(201).json(newCourse);
  } catch (err) {
    console.error('Error creating course:', err);
    res.status(500).json({ error: 'Failed to create course' });
  }
});

// PUT /api/courses/:id - Update a course
router.put('/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Invalid course id' });
    }

    const { name, description, target_date, status } = req.body;
    if ([name, description, target_date, status].every(v => v === undefined)) {
      return res.status(400).json({ error: 'At least one field (name, description, target_date, status) must be provided for update' });
    }

    if (target_date !== undefined && !isValidDate(target_date)) {
      return res.status(400).json({ error: 'target_date must be in YYYY-MM-DD format' });
    }

    if (status !== undefined && !isValidStatus(status)) {
      return res.status(400).json({ error: `Invalid status. Allowed values: ${ALLOWED_STATUSES.join(', ')}` });
    }

    const courses = await readAllCourses();
    const idx = courses.findIndex(c => c.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Course not found' });
    }

    const existing = courses[idx];
    const updated = {
      ...existing,
      name: name ?? existing.name,
      description: description ?? existing.description,
      target_date: target_date ?? existing.target_date,
      status: status ?? existing.status
      // created_at remains the same; it's a creation timestamp
    };

    courses[idx] = updated;
    await writeAllCourses(courses);

    res.json(updated);
  } catch (err) {
    console.error('Error updating course:', err);
    res.status(500).json({ error: 'Failed to update course' });
  }
});

// DELETE /api/courses/:id - Delete a course
router.delete('/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Invalid course id' });
    }

    const courses = await readAllCourses();
    const idx = courses.findIndex(c => c.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Course not found' });
    }

    const [removed] = courses.splice(idx, 1);
    await writeAllCourses(courses);

    res.json(removed);
  } catch (err) {
    console.error('Error deleting course:', err);
    res.status(500).json({ error: 'Failed to delete course' });
  }
});

// GET /api/courses/stats - Get statistics about courses
router.get('/stats', async (req, res) => {
  try {
    const courses = await readAllCourses();
    const total = courses.length;
    // Initialize counts for each allowed status
    const byStatus = {
      'Not Started': 0,
      'In Progress': 0,
      'Completed': 0
    };

    for (const c of courses) {
      if (ALLOWED_STATUSES.includes(c.status)) {
        byStatus[c.status] += 1;
      }
    }

    res.json({ total, byStatus });
  } catch (err) {
    console.error('Error fetching stats:', err);
    res.status(500).json({ error: 'Failed to fetch course stats' });
  }
});

// Mount the router under /api/courses
app.use('/api/courses', router);

// Start the server after ensuring data file exists
ensureDataFile().then(() => {
  const PORT = 5000; // required port
  app.listen(PORT, () => {
    console.log(`CodeCraftHub API running on http://localhost:${PORT}/api/courses`);
  });
}).catch((err) => {
  console.error('Failed to initialize data file:', err);
  process.exit(1);
});

