
const express = require("express");
const cors = require("cors");
const http = require("http");
const { Pool } = require("pg");
const axios = require("axios");
const { Server } = require("socket.io");
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
require("dotenv").config();

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

app.use(cors());
app.use(express.json());

const pool = new Pool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD
});

// ---------------- LIVE SIMULATION CONTROLLER ----------------

let simulatorProcess = null;

const SIMULATOR_DIR = path.join(
    __dirname,
    "..",
    "streaming-rules"
);

const PYTHON_EXECUTABLE = path.join(
    SIMULATOR_DIR,
    ".venv",
    "Scripts",
    "python.exe"
);

// ---------------- SIMULATION CONTROL APIs ----------------

// Check simulation status
app.get("/api/simulation/status", (req, res) => {

    const running =
        simulatorProcess !== null &&
        simulatorProcess.exitCode === null;

    res.json({
        running
    });
});


// Start live simulation
app.post("/api/simulation/start", (req, res) => {

    if (
        simulatorProcess &&
        simulatorProcess.exitCode === null
    ) {
        return res.status(409).json({
            message: "Simulation is already running"
        });
    }

    const simulatorPath = path.join(
        SIMULATOR_DIR,
        "live_simulator.py"
    );

    if (!fs.existsSync(PYTHON_EXECUTABLE)) {
        return res.status(500).json({
            error: "Python virtual environment not found",
            path: PYTHON_EXECUTABLE
        });
    }

    if (!fs.existsSync(simulatorPath)) {
        return res.status(500).json({
            error: "Live simulator file not found"
        });
    }

    const child = spawn(
        PYTHON_EXECUTABLE,
        ["-u", "live_simulator.py"],
        {
            cwd: SIMULATOR_DIR,
            windowsHide: true,
            stdio: ["ignore", "pipe", "pipe"]
        }
    );

    simulatorProcess = child;

    child.stdout.on("data", (data) => {
        console.log("[SIMULATOR]", data.toString().trim());
    });

    child.stderr.on("data", (data) => {
        console.error("[SIMULATOR ERROR]", data.toString().trim());
    });

    child.on("error", (error) => {
        console.error("Simulator process error:", error.message);

        if (simulatorProcess === child) {
            simulatorProcess = null;
        }
    });

    child.on("exit", (code, signal) => {
        console.log(
            `Simulator exited. Code: ${code}, Signal: ${signal}`
        );

        if (simulatorProcess === child) {
            simulatorProcess = null;
        }
    });

    res.status(202).json({
        message: "Live simulation started",
        running: true
    });
});


// Stop live simulation
app.post("/api/simulation/stop", (req, res) => {

    if (
        !simulatorProcess ||
        simulatorProcess.exitCode !== null
    ) {
        return res.json({
            message: "Simulation is already stopped",
            running: false
        });
    }

    simulatorProcess.kill("SIGINT");

    res.json({
        message: "Simulation stop signal sent",
        running: true
    });
});

// Health check
app.get("/api/health", async (req, res) => {
    try {
        await pool.query("SELECT 1");
        res.json({
            status: "Backend running",
            database: "Connected"
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Synchronize RUL predictions from FastAPI to PostgreSQL
app.post("/api/sync-rul", async (req, res) => {
    try {
        const response = await axios.get(
            `${process.env.RUL_API_URL}/transformers`,
            { timeout: 10000 }
        );

        const transformers = response.data.transformers;

        for (const item of transformers) {
            await pool.query(
                `UPDATE transformers
                 SET predicted_rul = $1,
                     observations_used = $2,
                     source_file = $3,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE transformer_id = $4`,
                [
                    item.predicted_rul,
                    item.observations_used,
                    item.source_file,
                    item.transformer_id
                ]
            );
        }

        io.emit("rul-updated", transformers);

        res.json({
            message: "RUL predictions synchronized successfully",
            total_updated: transformers.length,
            transformers
        });

    } catch (error) {
        console.error("RUL synchronization error:", error.message);
        res.status(500).json({ error: error.message });
    }
});


// Receive live DGA readings and updated RUL predictions
app.post("/api/live-rul", async (req, res) => {
    const {
        transformer_id,
        cluster_id,
        reading,
        predicted_rul,
        observations_used
    } = req.body;

    if (
        !transformer_id ||
        !cluster_id ||
        !reading ||
        !Number.isFinite(Number(predicted_rul)) ||
        !Number.isInteger(observations_used)
    ) {
        return res.status(400).json({
            error: "Invalid live RUL data"
        });
    }

    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        const transformer = await client.query(
            `SELECT cluster_id FROM transformers
             WHERE transformer_id = $1 FOR UPDATE`,
            [transformer_id]
        );

        if (transformer.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({
                error: "Transformer not found"
            });
        }

        if (transformer.rows[0].cluster_id !== cluster_id) {
            await client.query("ROLLBACK");
            return res.status(400).json({
                error: "Cluster ID mismatch"
            });
        }

        await client.query(
            `INSERT INTO readings
             (transformer_id, cluster_id, reading_type, reading_data)
             VALUES ($1, $2, 'DGA', $3)`,
            [transformer_id, cluster_id, reading]
        );

        await client.query(
            `UPDATE transformers
             SET predicted_rul = $1,
                 observations_used = $2,
                 updated_at = CURRENT_TIMESTAMP
             WHERE transformer_id = $3`,
            [predicted_rul, observations_used, transformer_id]
        );

        await client.query("COMMIT");

        const update = {
            transformer_id,
            cluster_id,
            reading,
            predicted_rul,
            observations_used
        };

        io.emit("transformer-updated", update);

        res.json({
            message: "Live DGA reading and RUL saved",
            ...update
        });

    } catch (error) {
        await client.query("ROLLBACK");
        console.error("Live RUL storage error:", error.message);
        res.status(500).json({ error: error.message });
    } finally {
        client.release();
    }
});




// Receive electrical readings and store generated alerts
app.post("/api/electrical-reading", async (req, res) => {
    const {
        transformer_id,
        cluster_id,
        reading,
        alerts = []
    } = req.body;

    if (
        !transformer_id ||
        !cluster_id ||
        !reading ||
        typeof reading !== "object" ||
        Array.isArray(reading) ||
        !Array.isArray(alerts)
    ) {
        return res.status(400).json({
            error: "Invalid electrical reading or alerts"
        });
    }

    const client = await pool.connect();
    const savedAlerts = [];

    try {
        await client.query("BEGIN");

        const transformer = await client.query(
            `SELECT cluster_id FROM transformers
             WHERE transformer_id = $1 FOR UPDATE`,
            [transformer_id]
        );

        if (transformer.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({
                error: "Transformer not found"
            });
        }

        if (transformer.rows[0].cluster_id !== cluster_id) {
            await client.query("ROLLBACK");
            return res.status(400).json({
                error: "Cluster ID mismatch"
            });
        }

        // Save electrical reading
        await client.query(
            `INSERT INTO readings
             (transformer_id, cluster_id, reading_type, reading_data)
             VALUES ($1, $2, 'ELECTRICAL', $3)`,
            [transformer_id, cluster_id, reading]
        );

        // Save each detected threshold alert
        for (const alert of alerts) {
            const parameter = alert.parameter;
            const measuredValue = Number(alert.value);
            const thresholdValue = Number(alert.limit);
            const alertType = alert.alert_type;
            const status = alert.status;

            if (
                typeof parameter !== "string" ||
                !Number.isFinite(measuredValue) ||
                !Number.isFinite(thresholdValue) ||
                !["HIGH", "LOW"].includes(alertType) ||
                !["WARNING", "CRITICAL"].includes(status)
            ) {
                throw new Error("Invalid alert data");
            }

            const result = await client.query(
                `INSERT INTO alerts
                 (transformer_id, cluster_id, parameter,
                  measured_value, threshold_value, alert_type, status)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)
                 RETURNING *`,
                [
                    transformer_id,
                    cluster_id,
                    parameter,
                    measuredValue,
                    thresholdValue,
                    alertType,
                    status
                ]
            );

            savedAlerts.push(result.rows[0]);
        }

        await client.query("COMMIT");

        const update = {
            transformer_id,
            cluster_id,
            reading,
            alerts: savedAlerts
        };

        io.emit("electrical-updated", update);

        savedAlerts.forEach((alert) => {
            io.emit("alert-created", alert);
        });

        res.json({
            message: "Electrical reading and alerts saved",
            ...update
        });

    } catch (error) {
        await client.query("ROLLBACK");
        console.error("Electrical storage error:", error.message);

        res.status(500).json({
            error: error.message
        });

    } finally {
        client.release();
    }
});



// Get active electrical alerts
app.get("/api/alerts", async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT
                id,
                transformer_id,
                cluster_id,
                parameter,
                measured_value,
                threshold_value,
                alert_type,
                status,
                lifecycle_status,
                acknowledged_at,
                resolved_at,
                resolution_note,
                created_at
            FROM alerts
            WHERE lifecycle_status != 'RESOLVED'
            ORDER BY created_at DESC
            LIMIT 100
        `);

        res.json({
            total: result.rows.length,
            alerts: result.rows
        });

    } catch (error) {
        console.error("Alert retrieval error:", error.message);

        res.status(500).json({
            error: error.message
        });
    }
});

// Get latest electrical reading for every transformer
app.get("/api/electrical-readings", async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT
                t.transformer_id,
                t.cluster_id,
                r.reading_data,
                r.recorded_at
            FROM transformers t
            LEFT JOIN LATERAL (
                SELECT reading_data, recorded_at
                FROM readings
                WHERE transformer_id = t.transformer_id
                  AND reading_type = 'ELECTRICAL'
                ORDER BY recorded_at DESC
                LIMIT 1
            ) r ON true
            ORDER BY t.transformer_id
        `);

        res.json({
            total: result.rows.length,
            readings: result.rows.map(row => ({
                transformer_id: row.transformer_id,
                cluster_id: row.cluster_id,
                reading: row.reading_data,
                recorded_at: row.recorded_at
            }))
        });

    } catch (error) {
        console.error("Electrical readings retrieval error:", error.message);
        res.status(500).json({ error: error.message });
    }
});


// Acknowledge an open alert
app.patch("/api/alerts/:id/acknowledge", async (req, res) => {
    const { id } = req.params;

    if (!/^\d+$/.test(id) || BigInt(id) <= 0n) {
        return res.status(400).json({ error: "Invalid alert ID" });
    }

    try {
        const result = await pool.query(
            `UPDATE alerts
             SET lifecycle_status = 'ACKNOWLEDGED',
                 acknowledged_at = CURRENT_TIMESTAMP
             WHERE id = $1
               AND lifecycle_status = 'OPEN'
             RETURNING *`,
            [id]
        );

        if (result.rows.length === 0) {
            const existing = await pool.query(
                "SELECT lifecycle_status FROM alerts WHERE id = $1",
                [id]
            );

            if (existing.rows.length === 0) {
                return res.status(404).json({
                    error: "Alert not found"
                });
            }

            return res.status(409).json({
                error: `Alert cannot be acknowledged. Current status: ${existing.rows[0].lifecycle_status}`
            });
        }

        const updatedAlert = result.rows[0];

        io.emit("alert-updated", updatedAlert);

        res.json({
            message: "Alert acknowledged successfully",
            alert: updatedAlert
        });

    } catch (error) {
        console.error("Alert acknowledgement error:", error.message);
        res.status(500).json({ error: error.message });
    }
});


// Resolve an open or acknowledged alert
app.patch("/api/alerts/:id/resolve", async (req, res) => {
    const { id } = req.params;
    const { resolution_note } = req.body || {};

    if (!/^\d+$/.test(id) || BigInt(id) <= 0n) {
        return res.status(400).json({ error: "Invalid alert ID" });
    }

    if (
        resolution_note !== undefined &&
        (typeof resolution_note !== "string" ||
         resolution_note.length > 1000)
    ) {
        return res.status(400).json({
            error: "Resolution note must be a string of at most 1000 characters"
        });
    }

    try {
        const result = await pool.query(
            `UPDATE alerts
             SET lifecycle_status = 'RESOLVED',
                 resolved_at = CURRENT_TIMESTAMP,
                 resolution_note = $2
             WHERE id = $1
               AND lifecycle_status IN ('OPEN', 'ACKNOWLEDGED')
             RETURNING *`,
            [id, resolution_note?.trim() || null]
        );

        if (result.rows.length === 0) {
            const existing = await pool.query(
                "SELECT lifecycle_status FROM alerts WHERE id = $1",
                [id]
            );

            if (existing.rows.length === 0) {
                return res.status(404).json({
                    error: "Alert not found"
                });
            }

            return res.status(409).json({
                error: `Alert cannot be resolved. Current status: ${existing.rows[0].lifecycle_status}`
            });
        }

        const updatedAlert = result.rows[0];

        io.emit("alert-updated", updatedAlert);

        res.json({
            message: "Alert resolved successfully",
            alert: updatedAlert
        });

    } catch (error) {
        console.error("Alert resolution error:", error.message);
        res.status(500).json({ error: error.message });
    }
});

// Get all transformers
app.get("/api/transformers", async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM transformers ORDER BY transformer_id"
        );

        res.json({
            total: result.rows.length,
            transformers: result.rows
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get one transformer
app.get("/api/transformers/:id", async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM transformers WHERE transformer_id = $1",
            [req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "Transformer not found"
            });
        }

        res.json(result.rows[0]);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get cluster summaries
app.get("/api/clusters", async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT
                cluster_id,
                COUNT(*) AS total_transformers,
                ROUND(AVG(predicted_rul)::numeric, 2) AS average_rul,
                COUNT(*) FILTER (
                    WHERE status = 'CRITICAL'
                ) AS critical_count
            FROM transformers
            GROUP BY cluster_id
            ORDER BY cluster_id
        `);

        res.json(result.rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

io.on("connection", (socket) => {
    console.log("Dashboard client connected:", socket.id);

    socket.on("disconnect", () => {
        console.log("Dashboard client disconnected:", socket.id);
    });
});

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
    console.log(`Transformer backend running on port ${PORT}`);
});
