"use client";
import { Toaster as Sonner } from "sonner";

function Toaster(props) {
  return <Sonner richColors closeButton position="top-right" toastOptions={{ duration: 3500 }} {...props} />;
}

export { Toaster };
