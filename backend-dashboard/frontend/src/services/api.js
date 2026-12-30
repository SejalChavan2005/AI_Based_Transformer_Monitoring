
import axios from "axios";

const API = axios.create({
  baseURL: `${import.meta.env.VITE_API_URL}/api`,
  headers: {
    "Content-Type": "application/json",
  },
});

export const getTransformers = async () => {
  const response = await API.get("/transformers");
  return response.data;
};

export const getTransformer = async (id) => {
  const response = await API.get(`/transformers/${id}`);
  return response.data;
};

export const getClusters = async () => {
  const response = await API.get("/clusters");
  return response.data;
};


export const getElectricalReadings = async () => {
  const response = await API.get("/electrical-readings");
  return response.data;
};


export const getAlerts = async () => {
  const response = await API.get("/alerts");
  return response.data;
};

export default API;
export const acknowledgeAlert = async (id) => {
  const response = await API.patch(`/alerts/${id}/acknowledge`);
  return response.data;
};

export const resolveAlert = async (id, resolution_note = "") => {
  const response = await API.patch(`/alerts/${id}/resolve`, {
    resolution_note,
  });
  return response.data;
};