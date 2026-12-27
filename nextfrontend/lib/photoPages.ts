/**
 * Public pages laid over photographs. On these the navbar is see-through and overlaps the page
 * (each one pads its own top by 4rem), and the footer's photo dissolves up into the page's last
 * section instead of starting at a hard edge. Every other page gets the solid night-green navbar.
 */
export const PHOTO_PAGES = ['/', '/how-it-works', '/browse', '/login', '/register', '/credits'];

export const isPhotoPage = (pathname: string | null) => PHOTO_PAGES.includes(pathname ?? '');
