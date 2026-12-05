export const shareDuration = 60 * 60 * 1000;

export function mapUrl(position) {
  return 'https://www.google.com/maps/search/?api=1&query=' +
    encodeURIComponent(position.latitude + ',' + position.longitude);
}
