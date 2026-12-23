export function validBooking(value: any): boolean {
  return typeof value?.serviceId === 'string' && /^[0-9a-f-]{36}$/i.test(value.serviceId)
    && typeof value.customer === 'string' && value.customer.trim().length > 0 && value.customer.length <= 160
    && typeof value.startsAt === 'string' && Number.isFinite(Date.parse(value.startsAt));
}
export function overlaps(start: number, end: number, otherStart: number, otherEnd: number) {
  return start < otherEnd && end > otherStart;
}
export function waitMinutes(created: Date, called: Date) {
  return Math.max(0, Math.round((called.getTime() - created.getTime()) / 60000));
}
