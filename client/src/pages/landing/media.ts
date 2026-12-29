export const HERO_POSTER = "/media/upwrite-reading.webp";
export const FILM_POSTER = "/media/upwrite-film.webp";
export const FULL_FILM = "/media/upwrite-film.mp4";

export function heroVideoSource() {
  return window.matchMedia("(max-width: 640px)").matches
    ? "/media/upwrite-hero-540.mp4"
    : "/media/upwrite-hero-900.mp4";
}
