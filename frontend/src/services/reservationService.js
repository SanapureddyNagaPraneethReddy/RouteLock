import { api } from './api';

export async function holdSeats(tripId, quantity, seatNumbers) {
  const { data } = await api.post('/reservations/hold', {
    trip_id: tripId,
    quantity,
    seat_numbers: seatNumbers,
  });
  return data;
}

export async function confirmReservation(reservationId, idempotencyKey) {
  const { data } = await api.post(
    `/reservations/${reservationId}/confirm`,
    null,
    {
      headers: {
        'Idempotency-Key': idempotencyKey,
      },
    },
  );
  return data;
}

export async function cancelReservation(reservationId) {
  const { data } = await api.post(`/reservations/${reservationId}/cancel`);
  return data;
}

export async function listMyBookings() {
  const { data } = await api.get('/reservations/me');
  return data;
}

export async function getReservation(reservationId) {
  const { data } = await api.get(`/reservations/${reservationId}`);
  return data;
}
