import { api } from './api';

export async function listTrips() {
  const { data } = await api.get('/trips');
  return data;
}

export async function getTrip(tripId) {
  const { data } = await api.get(`/trips/${tripId}`);
  return data;
}

export async function createTrip(payload) {
  const { data } = await api.post('/trips', payload);
  return data;
}

export async function reconcileTrip(tripId) {
  const { data } = await api.get(`/trips/${tripId}/reconcile`);
  return data;
}
