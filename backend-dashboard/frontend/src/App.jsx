import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import socket from "./services/socket";
import { useEffect, useState } from "react";
import {
  Activity,
  Zap,
  Server,
  Layers,
  RefreshCw,
  AlertTriangle,
  Gauge,
} from "lucide-react";

import {
  getTransformers,
  getElectricalReadings,
  getAlerts,
  acknowledgeAlert,
  resolveAlert,
  getSimulationStatus,
  startSimulation,
  stopSimulation,
} from "./services/api";

import "./App.css";

function App() {
  const [selectedTransformer, setSelectedTransformer] = useState(null);
  const [transformers, setTransformers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [electricalReadings, setElectricalReadings] = useState([]);
  const [selectedElectricalId, setSelectedElectricalId] = useState("T001");
  const [electricalError, setElectricalError] = useState("");
  const [alerts, setAlerts] = useState([]);
  const [alertsError, setAlertsError] = useState("");
  const [alertActionError, setAlertActionError] = useState("");
  const [processingAlertId, setProcessingAlertId] = useState(null);
  const [activePage, setActivePage] = useState("Overview");
  const [simulationRunning, setSimulationRunning] = useState(false);
  const [simulationLoading, setSimulationLoading] = useState(true);
  const [simulationError, setSimulationError] = useState("");


const selectedElectrical = electricalReadings.find(
  (item) => item.transformer_id === selectedElectricalId
);

const totalAlerts = alerts.length;

const criticalAlerts = alerts.filter(
  (alert) => alert.status === "CRITICAL"
).length;

const warningAlerts = alerts.filter(
  (alert) => alert.status === "WARNING"
).length;

  const fetchTransformers = async () => {
    try {
      setError("");
      const data = await getTransformers();
      setTransformers(data.transformers || []);
    } catch (err) {
      console.error("Dashboard API error:", err);
      setError("Unable to connect to the backend. Check that Node.js is running.");
    } finally {
      setLoading(false);
    }
  };

const fetchAlerts = async () => {
  try {
    const data = await getAlerts();
    setAlerts(data.alerts || []);
    setAlertsError("");
  } catch (err) {
    console.error("Alerts API error:", err);
    setAlertsError("Unable to load alerts.");
  }
};

const handleAcknowledge = async (id) => {
  try {
    setProcessingAlertId(id);
    setAlertActionError("");

    await acknowledgeAlert(id);
    await fetchAlerts();
  } catch (err) {
    console.error("Acknowledge alert error:", err);
    setAlertActionError(
      err.response?.data?.error || "Unable to acknowledge alert."
    );
  } finally {
    setProcessingAlertId(null);
  }
};

const handleResolve = async (id) => {
  const resolutionNote = window.prompt(
    "Enter a resolution note (optional):"
  );

  if (resolutionNote === null) return;

  try {
    setProcessingAlertId(id);
    setAlertActionError("");

    await resolveAlert(id, resolutionNote);
    await fetchAlerts();
  } catch (err) {
    console.error("Resolve alert error:", err);
    setAlertActionError(
      err.response?.data?.error || "Unable to resolve alert."
    );
  } finally {
    setProcessingAlertId(null);
  }
};

const fetchElectricalReadings = async () => {
  try {
    const data = await getElectricalReadings();
    setElectricalReadings(data.readings || []);
    setElectricalError("");
  } catch (err) {
    console.error("Electrical readings API error:", err);
    setElectricalError("Unable to load electrical readings.");
  }
};

const fetchSimulationStatus = async () => {
  try {
    const data = await getSimulationStatus();
    setSimulationRunning(data.running);
    setSimulationError("");
  } catch (err) {
    console.error("Simulation status error:", err);
    setSimulationError("Unable to fetch simulation status.");
  } finally {
    setSimulationLoading(false);
  }
};

const handleSimulationToggle = async () => {
  try {
    setSimulationLoading(true);
    setSimulationError("");

    if (simulationRunning) {
      await stopSimulation();

      // Wait until the Python process actually stops.
      let stopped = false;

      for (let i = 0; i < 10; i++) {
        await new Promise((resolve) => setTimeout(resolve, 500));

        const data = await getSimulationStatus();

        if (!data.running) {
          stopped = true;
          break;
        }
      }

      if (!stopped) {
        throw new Error("Simulator did not stop. Please check the backend.");
      }

      setSimulationRunning(false);
    } else {
      await startSimulation();
      setSimulationRunning(true);
    }
  } catch (err) {
    console.error("Simulation control error:", err);
    setSimulationError(
      err.response?.data?.error ||
      err.message ||
      "Unable to control simulation."
    );

    await fetchSimulationStatus();
  } finally {
    setSimulationLoading(false);
  }
};  

useEffect(() => {
  // Load initial dashboard data
  fetchTransformers();
  fetchElectricalReadings();
  fetchAlerts();

  // Establish Socket.IO connection
  socket.connect();

  // Refresh data whenever the backend emits an update
const handleUpdate = () => {
  fetchTransformers();
  fetchElectricalReadings();
  fetchAlerts();
};

  socket.on("transformer-updated", handleUpdate);
  socket.on("rul-updated", handleUpdate);
  socket.on("electrical-updated", handleUpdate);
  socket.on("alert-created", fetchAlerts);
  socket.on("alert-updated", fetchAlerts);

  socket.on("connect", () => {
    console.log("Live monitoring connected:", socket.id);
  });

  socket.on("connect_error", (error) => {
    console.error("Socket connection error:", error.message);
  });

  return () => {
    socket.off("transformer-updated", handleUpdate);
    socket.off("rul-updated", handleUpdate);
    socket.off("electrical-updated", handleUpdate);
    socket.off("alert-created", fetchAlerts);
    socket.off("alert-updated", fetchAlerts);
    socket.disconnect();
  };
}, []);

useEffect(() => {
  fetchSimulationStatus();
}, []);

  const clusters = ["C1", "C2", "C3"];

  const getClusterTransformers = (clusterId) =>
    transformers.filter((t) => t.cluster_id === clusterId);

  const averageRUL =
    transformers.length > 0
      ? (
          transformers.reduce(
            (sum, t) => sum + Number(t.predicted_rul || 0),
            0
          ) / transformers.length
        ).toFixed(2)
      : "—";

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <Zap size={25} />
          </div>
          <div>
            <h2>GRIDWATCH</h2>
            <span>TRANSFORMER INTELLIGENCE</span>
          </div>
        </div>

        <div className="nav-label">MAIN MENU</div>

<div
  className={`nav-item ${activePage === "Overview" ? "active" : ""}`}
  onClick={() => setActivePage("Overview")}
>
  <Activity size={19} />
  <span>Overview</span>
</div>

<div
  className={`nav-item ${activePage === "Transformers" ? "active" : ""}`}
  onClick={() => setActivePage("Transformers")}
>
  <Server size={19} />
  <span>Transformers</span>
</div>

<div
  className={`nav-item ${activePage === "Clusters" ? "active" : ""}`}
  onClick={() => setActivePage("Clusters")}
>
  <Layers size={19} />
  <span>Clusters</span>
</div>

<div
  className={`nav-item ${activePage === "Alerts" ? "active" : ""}`}
  onClick={() => setActivePage("Alerts")}
>
  <AlertTriangle size={19} />
  <span>Alerts</span>
</div>

        <div className="sidebar-bottom">
          <div className="system-indicator"></div>
          <div>
            <strong>Monitoring platform</strong>
            <span>Development environment</span>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="eyebrow">POWER SYSTEMS / MONITORING</p>
            <h1>Transformer Overview</h1>
            <p className="subtitle">
              AI-based overload prediction and monitoring system
            </p>
          </div>

          <button
  className={`refresh-button ${simulationRunning ? "simulation-active" : ""}`}
  onClick={handleSimulationToggle}
  disabled={simulationLoading}
>
  {simulationLoading ? (
    <>
      <RefreshCw size={16} className="spin" />
      Checking...
    </>
  ) : simulationRunning ? (
    <>
      <span className="live-dot"></span>
      Stop Simulation
    </>
  ) : (
    <>
      <Activity size={16} />
      Start Simulation
    </>
  )}
</button>
        </header>

        {simulationError && (
  <div className="error-message">{simulationError}</div>
)}

        {error && <div className="error-message">{error}</div>}

        <section className="stats-grid">
          <div className="stat-card">
            <div className="stat-icon blue"><Server /></div>
            <p>Total Transformers</p>
            <h2>{loading ? "..." : transformers.length}</h2>
            <span>Registered transformer identities</span>
          </div>

          <div className="stat-card">
            <div className="stat-icon purple"><Layers /></div>
            <p>Active Clusters</p>
            <h2>03</h2>
            <span>Five transformers per cluster</span>
          </div>

          <div className="stat-card">
            <div className="stat-icon green"><Gauge /></div>
            <p>Average Predicted RUL</p>
            <h2>{loading ? "..." : averageRUL}</h2>
            <span>Model output · unit not yet verified</span>
          </div>

          <div className="stat-card">
            <div className="stat-icon orange"><Activity /></div>
            <p>RUL Predictions</p>
            <h2>{loading ? "..." : transformers.filter(
              (t) => t.predicted_rul !== null
            ).length}</h2>
            <span>Transformers with stored predictions</span>
          </div>
        </section>


<section className="chart-section">
  <div className="chart-heading">
    <div>
      <p className="eyebrow">PREDICTIVE ANALYTICS</p>
      <h2>Transformer RUL Comparison</h2>
      <p>Predicted Remaining Useful Life across all registered transformers</p>
    </div>
  </div>

  <div className="chart-container">
    {!loading && transformers.length > 0 ? (
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={transformers}
          margin={{ top: 15, right: 20, left: 5, bottom: 10 }}
        >
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="transformer_id"
            tick={{ fontSize: 11 }}
            interval={0}
          />
          <YAxis
            tick={{ fontSize: 11 }}
            label={{
              value: "Predicted RUL",
              angle: -90,
              position: "insideLeft",
            }}
          />
          <Tooltip />
          <Bar
            dataKey="predicted_rul"
            fill="#4776d0"
            radius={[5, 5, 0, 0]}
            name="Predicted RUL"
          />
        </BarChart>
      </ResponsiveContainer>
    ) : (
      <p className="loading">Loading chart data...</p>
    )}
  </div>
</section>


<section className="electrical-section">
  <div className="electrical-heading">
    <div>
      <p className="eyebrow">REAL-TIME MONITORING</p>
      <h2>Electrical Parameters</h2>
      <p>Latest stored sensor readings for the selected transformer</p>
    </div>

    <select
      value={selectedElectricalId}
      onChange={(e) => setSelectedElectricalId(e.target.value)}
      className="transformer-select"
    >
      {transformers.map((t) => (
        <option key={t.transformer_id} value={t.transformer_id}>
          {t.transformer_id} — {t.cluster_id}
        </option>
      ))}
    </select>
  </div>

  {electricalError && (
    <div className="error-message">{electricalError}</div>
  )}

  {!selectedElectrical ? (
    <p className="loading">No electrical readings available for this transformer.</p>
  ) : (
    <>
      <div className="electrical-grid">
        {[
          { label: "Voltage L1", key: "VL1", group: "VOLTAGE" },
          { label: "Voltage L2", key: "VL2", group: "VOLTAGE" },
          { label: "Voltage L3", key: "VL3", group: "VOLTAGE" },
          { label: "Current L1", key: "IL1", group: "CURRENT" },
          { label: "Current L2", key: "IL2", group: "CURRENT" },
          { label: "Current L3", key: "IL3", group: "CURRENT" },
          { label: "Ambient Temperature", key: "ATI", group: "TEMPERATURE" },
          { label: "Oil Temperature", key: "OTI", group: "TEMPERATURE" },
          { label: "Winding Temperature", key: "WTI", group: "TEMPERATURE" },
        ].map((sensor) => (
          <div className="sensor-card" key={sensor.key}>
            <span className="sensor-group">{sensor.group}</span>
            <p>{sensor.label}</p>
            <h3>
              {selectedElectrical.reading?.[sensor.key] ?? "—"}
            </h3>
            <span className="sensor-code">{sensor.key}</span>
          </div>
        ))}
      </div>

      <p className="sensor-timestamp">
        Last recorded:{" "}
        {selectedElectrical.recorded_at
          ? new Date(selectedElectrical.recorded_at).toLocaleString()
          : "Timestamp unavailable"}
      </p>
    </>
  )}
  
  <p className="details-note">
    Values are displayed as received from the database. Measurement units
    and electrical safety thresholds have not yet been verified.
  </p>
</section>

{/* ALERT CENTRE */}
<section className="alerts-section">

  <div className="section-heading">
    <div>
      <h2>Electrical Alert Centre</h2>
      <p>Threshold breach monitoring and notifications</p>
    </div>

    <span className="alert-live-indicator">
      <span className="live-dot"></span>
      Live Monitoring
    </span>
  </div>

  {/* Alert summary cards */}
  <div className="alert-summary-grid">

    <div className="alert-summary-card">
      <div className="alert-card-icon total-icon">
        <Activity size={21} />
      </div>
      <div>
        <p>Total Alerts</p>
        <h3>{totalAlerts}</h3>
      </div>
    </div>

    <div className="alert-summary-card">
      <div className="alert-card-icon critical-icon">
        <AlertTriangle size={21} />
      </div>
      <div>
        <p>Critical Alerts</p>
        <h3>{criticalAlerts}</h3>
      </div>
    </div>

    <div className="alert-summary-card">
      <div className="alert-card-icon warning-icon">
        <AlertTriangle size={21} />
      </div>
      <div>
        <p>Warning Alerts</p>
        <h3>{warningAlerts}</h3>
      </div>
    </div>

  </div>
  
  {alertActionError && (
  <p className="alerts-message error-message">{alertActionError}</p>
)}

  {/* Recent alerts table */}
  <div className="alerts-table-container">

    <div className="alerts-table-header">
      <div>
        <h3>Recent Electrical Alerts</h3>
        <p>Latest recorded threshold breaches</p>
      </div>

      <span className="alert-count">
        {totalAlerts} Records
      </span>
    </div>

    {alertsError ? (
      <p className="alerts-message error-message">
        {alertsError}
      </p>
    ) : alerts.length === 0 ? (
      <div className="alerts-message">
        <Activity size={28} />
        <p>No electrical alerts recorded yet.</p>
      </div>
    ) : (
      <div className="alerts-table-scroll">
        <table className="alerts-table">
          <thead>
            <tr>
              <th>Transformer</th>
              <th>Cluster</th>
              <th>Parameter</th>
              <th>Measured</th>
              <th>Threshold</th>
              <th>Type</th>
              <th>Severity</th>
              <th>Time</th>
              <th>Lifecycle</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {alerts.map((alert) => (
              <tr key={alert.id}>
                <td>{alert.transformer_id}</td>
                <td>{alert.cluster_id}</td>
                <td>{alert.parameter}</td>
                <td>{alert.measured_value}</td>
                <td>{alert.threshold_value}</td>
                <td>{alert.alert_type}</td>
                <td>
                  <span
                    className={`severity-badge ${alert.status.toLowerCase()}`}
                  >
                    {alert.status}
                  </span>
                </td>
                <td>
  <span
    className={`lifecycle-badge ${(alert.lifecycle_status || "OPEN").toLowerCase()}`}
  >
    {alert.lifecycle_status || "OPEN"}
  </span>
</td>

<td>
  <div className="alert-actions">
    {alert.lifecycle_status === "OPEN" && (
      <button
        className="alert-action-button acknowledge-button"
        onClick={() => handleAcknowledge(alert.id)}
        disabled={processingAlertId === alert.id}
      >
        {processingAlertId === alert.id ? "Processing..." : "Acknowledge"}
      </button>
    )}

    {["OPEN", "ACKNOWLEDGED"].includes(alert.lifecycle_status || "OPEN") && (
      <button
        className="alert-action-button resolve-button"
        onClick={() => handleResolve(alert.id)}
        disabled={processingAlertId === alert.id}
      >
        Resolve
      </button>
    )}
  </div>
</td>
                <td>
                  {new Date(alert.created_at).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}

  </div>

  <p className="alert-disclaimer">
    Alert records represent configured threshold breaches.
    Unconfigured electrical parameters are not safety-validated.
  </p>

</section>


        <section className="section-heading">
          <div>
            <p className="eyebrow">ASSET DISTRIBUTION</p>
            <h2>Cluster Monitoring</h2>
          </div>
          <span className="record-count">
            {transformers.length} registered assets
          </span>
        </section>

        {loading ? (
          <div className="loading">Loading transformer data...</div>
        ) : (
          <div className="cluster-grid">
            {clusters.map((clusterId) => {
              const items = getClusterTransformers(clusterId);

              return (
                <div className="cluster-card" key={clusterId}>
                  <div className="cluster-header">
                    <div>
                      <span className="cluster-label">CLUSTER</span>
                      <h3>{clusterId}</h3>
                    </div>
                    <span className="cluster-count">
                      {items.length} / 5
                    </span>
                  </div>

                  <div className="transformer-list">
                    {items.map((transformer) => (
                      <div
  className={`transformer-row ${
    selectedTransformer?.transformer_id === transformer.transformer_id
      ? "selected"
      : ""
  }`}
  key={transformer.transformer_id}
  onClick={() => setSelectedTransformer(transformer)}
>
                        <div className="transformer-identity">
                          <div className="transformer-icon">
                            <Zap size={17} />
                          </div>
                          <div>
                            <strong>{transformer.transformer_id}</strong>
                            <span>
                              {transformer.observations_used} observations
                            </span>
                          </div>
                        </div>

                        <div className="transformer-metrics">
                          <strong>
                            {Number(transformer.predicted_rul).toFixed(2)}
                          </strong>
                          <span>Predicted RUL</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}


{selectedTransformer && (
  <section className="details-panel">
    <div className="details-header">
      <div>
        <p className="eyebrow">TRANSFORMER DETAILS</p>
        <h2>{selectedTransformer.transformer_id}</h2>
      </div>

      <button
        className="close-details"
        onClick={() => setSelectedTransformer(null)}
      >
        Close ×
      </button>
    </div>

    <div className="details-grid">
      <div className="detail-item">
        <span>Cluster</span>
        <strong>{selectedTransformer.cluster_id}</strong>
      </div>

      <div className="detail-item">
        <span>Predicted RUL</span>
        <strong>
          {Number(selectedTransformer.predicted_rul).toFixed(2)}
        </strong>
      </div>

      <div className="detail-item">
        <span>Observations used</span>
        <strong>{selectedTransformer.observations_used}</strong>
      </div>

      <div className="detail-item">
        <span>Database status</span>
        <strong>{selectedTransformer.status || "Not available"}</strong>
      </div>
    </div>

    <p className="details-note">
      RUL is the model's predicted output. Its unit has not yet been verified.
      Database status is not a confirmed electrical safety assessment.
    </p>
  </section>
)}


        <footer className="dashboard-footer">
          <span>GRIDWATCH · AI Transformer Monitoring</span>
          <span>Data supplied by the project backend</span>
        </footer>
      </main>
    </div>
  );
}

export default App;
