// Errors a view handler throws to tell the frontend where to go instead of rendering.
// routes/views.js turns them into JSON responses; the frontend's api client calls Next's
// redirect() / notFound() with them, so pages behave exactly as before the split.

export class HttpRedirect extends Error {
  constructor(location, status = 307) {
    super(`Redirect to ${location}`);
    this.location = location;
    this.status = status;
  }
}

export class HttpNotFound extends Error {
  constructor() {
    super("Not found");
  }
}

export function redirect(location) {
  throw new HttpRedirect(location);
}

export function notFound() {
  throw new HttpNotFound();
}
