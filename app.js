// app.js
// CodeCraftHub: Single-file Express REST API for managing courses
// - CRUD operations for /api/courses
// - Data persisted in data/courses.json (auto-created if missing)
// - Each course: id (auto-increment from 1), name, description, target_date (YYYY-MM-DD),
//   status (Not Started, In Progress, Completed), created_at (timestamp)
// - Proper error handling and helpful comments for beginners
// - Server runs on port 5000 (configurable via PORT env var)

const express = require("express");
const fs = require("fs");
const path = require("path");

// Create the Express app
const app = express();

// Server port (5000 by default)
const PORT = process.env.PORT || 5000;

// Data storage paths
const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "courses.json");

// Allowed status values for validation
const ALLOWED_STATUS = ["Not Started", "In Progress", "Completed"];

// Middleware to parse JSON bodies
app.use(express.json());

// ---------------------------------------------------------------------------
// Data access utilities
// ---------------------------------------------------------------------------

// Ensure the data file exists. If not, create data directory and file with [].
async function ensureDataFileExists() {
  try {
    // Check if the file exists
    await fs.promises.access(DATA_FILE, fs.constants.F_OK);
  } catch (err) {
    if (err.code === "ENOENT") {
      // Create directory and file with an empty array
      await fs.promises.mkdir(DATA_DIR, { recursive: true });
      await fs.promises.writeFile(DATA_FILE, JSON.stringify([]), "utf8");
    } else {
      // Propagate unexpected errors
      throw err;
    }
  }
}

// Read all courses from the JSON file
async function readData() {
  try {
    const raw = await fs.promises.readFile(DATA_FILE, "utf8");
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) {
      // If the JSON is not an array, treat as error
      throw new Error("Invalid data format: expected an array");
    }
    return data;
  } catch (err) {
    // If the file somehow doesn't exist, initialize it
    if (err.code === "ENOENT") {
      await fs.promises.mkdir(DATA_DIR, { recursive: true });
      await fs.promises.writeFile(DATA_FILE, JSON.stringify([]), "utf8");
      return [];
    }
    // Propagate other I/O or parsing errors
    throw err;
  }
}

// Write the entire courses array back to the JSON file
async function writeData(data) {
  await fs.promises.writeFile(DATA_FILE, JSON.stringify(data, null, 2), "utf8");
}

// ---------------------------------------------------------------------------
// Helpers for validation
// ---------------------------------------------------------------------------

// Validate date format YYYY-MM-DD and verify calendar-valid date
function isValidDateYYYYMMDD(dateStr) {
  if (typeof dateStr !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;

  const [y, m, d] = dateStr.split("-").map(Number);
  // Use UTC to avoid timezone issues
  const dateObj = new Date(Date.UTC(y, m - 1, d));
  return (
    dateObj.getUTCFullYear() === y &&
    dateObj.getUTCMonth() === m - 1 &&
    dateObj.getUTCDate() === d
  );
}

// Validate that status is one of the allowed values
function isValidStatus(status) {
  return ALLOWED_STATUS.includes(status);
}

// ---------------------------------------------------------------------------
// API Routes (CRUD for courses)
// All routes are under /api as per requirement
// ---------------------------------------------------------------------------

const router = express.Router();

// POST /api/courses - Add a new course
// - Required fields in body: name, description, target_date, status
// - target_date must be in YYYY-MM-DD format
// - status must be one of Not Started, In Progress, Completed
router.post("/courses", async (req, res) => {
  try {
    const { name, description, target_date, status } = req.body;

    // Required fields check
    if (!name || !description || !target_date || !status) {
      return res.status(400).json({
        error:
          "Missing required fields: name, description, target_date, status",
      });
    }

    // Validate date and status
    if (!isValidDateYYYYMMDD(target_date)) {
      return res
        .status(400)
        .json({ error: "Invalid target_date. Expected format: YYYY-MM-DD" });
    }
    if (!isValidStatus(status)) {
      return res
        .status(400)
        .json({
          error: `Invalid status. Allowed: ${ALLOWED_STATUS.join(", ")}`,
        });
    }

    // Read existing courses to determine next incremental id
    const courses = await readData();
    const maxId = courses.reduce((m, c) => Math.max(m, c.id || 0), 0);
    const newId = maxId + 1;

    const newCourse = {
      id: newId,
      name,
      description,
      target_date,
      status,
      created_at: new Date().toISOString(),
    };

    courses.push(newCourse);
    await writeData(courses);

    res.status(201).json(newCourse);
  } catch (err) {
    console.error("Error creating course:", err);
    res
      .status(500)
      .json({ error: "Internal server error while creating course" });
  }
});

// GET /api/courses - Get all courses
router.get("/courses", async (req, res) => {
  try {
    const courses = await readData();
    res.json(courses);
  } catch (err) {
    console.error("Error reading courses:", err);
    res
      .status(500)
      .json({ error: "Internal server error while reading courses" });
  }
});

// GET /api/courses/:id - Get a specific course by id
// Note: The requirement mentions GET /api/courses/ to get a specific course,
// but a specific course typically requires an id. We implement the conventional
// and predictable path: /api/courses/:id
router.get("/courses/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: "Invalid course id" });
    }

    const courses = await readData();
    const course = courses.find((c) => c.id === id);
    if (!course) {
      return res.status(404).json({ error: "Course not found" });
    }

    res.json(course);
  } catch (err) {
    console.error("Error retrieving course:", err);
    res
      .status(500)
      .json({ error: "Internal server error while retrieving course" });
  }
});

// PUT /api/courses/:id - Replace a course completely
router.put("/courses/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { name, description, target_date, status } = req.body;

    // ID must be valid
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: "Invalid course id" });
    }

    // All fields required for PUT
    if (!name || !description || !target_date || !status) {
      return res.status(400).json({
        error:
          "Missing required fields: name, description, target_date, status",
      });
    }

    // Validate date and status
    if (!isValidDateYYYYMMDD(target_date)) {
      return res
        .status(400)
        .json({ error: "Invalid target_date. Expected format: YYYY-MM-DD" });
    }
    if (!isValidStatus(status)) {
      return res
        .status(400)
        .json({
          error: `Invalid status. Allowed: ${ALLOWED_STATUS.join(", ")}`,
        });
    }

    const courses = await readData();
    const idx = courses.findIndex((c) => c.id === id);
    if (idx === -1) return res.status(404).json({ error: "Course not found" });

    // Preserve created_at; replace other fields
    const updatedCourse = {
      id,
      name,
      description,
      target_date,
      status,
      created_at: courses[idx].created_at,
    };

    courses[idx] = updatedCourse;
    await writeData(courses);

    res.json(updatedCourse);
  } catch (err) {
    console.error("Error updating course:", err);
    res
      .status(500)
      .json({ error: "Internal server error while updating course" });
  }
});

// PATCH /api/courses/:id - Partially update a course
router.patch("/courses/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: "Invalid course id" });
    }

    const updates = req.body;
    if (!updates || typeof updates !== "object") {
      return res.status(400).json({ error: "Invalid update payload" });
    }

    // Validate any provided fields
    if (updates.target_date && !isValidDateYYYYMMDD(updates.target_date)) {
      return res
        .status(400)
        .json({ error: "Invalid target_date. Expected format: YYYY-MM-DD" });
    }
    if (updates.status && !isValidStatus(updates.status)) {
      return res
        .status(400)
        .json({
          error: `Invalid status. Allowed: ${ALLOWED_STATUS.join(", ")}`,
        });
    }

    const courses = await readData();
    const idx = courses.findIndex((c) => c.id === id);
    if (idx === -1) return res.status(404).json({ error: "Course not found" });

    const existing = courses[idx];
    const updatedCourse = {
      ...existing,
      ...updates,
    };

    courses[idx] = updatedCourse;
    await writeData(courses);

    res.json(updatedCourse);
  } catch (err) {
    console.error("Error patching course:", err);
    res
      .status(500)
      .json({ error: "Internal server error while patching course" });
  }
});

// DELETE /api/courses/:id - Delete a course
router.delete("/courses/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: "Invalid course id" });
    }

    const courses = await readData();
    const idx = courses.findIndex((c) => c.id === id);
    if (idx === -1) return res.status(404).json({ error: "Course not found" });

    // Remove the course
    courses.splice(idx, 1);
    await writeData(courses);

    // 204 No Content on success
    res.status(204).send();
  } catch (err) {
    console.error("Error deleting course:", err);
    res
      .status(500)
      .json({ error: "Internal server error while deleting course" });
  }
});

// Mount the API router under /api
app.use("/api", router);

// Optional: basic error-handling middleware for any uncaught errors
app.use((err, req, res, next) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ error: "Internal server error" });
});

// Initialize data file and start server
ensureDataFileExists()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`CodeCraftHub API listening on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Failed to initialize data storage:", err);
    process.exit(1);
  });
