import { ShieldCheck } from "lucide-react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { useAppSelector } from "../app/hooks";
import { canAccessStudio } from "../features/admin/adminApi";

export const AdminRoute = () => {
  const auth = useAppSelector((state) => state.auth);
  const location = useLocation();
  if (!auth.initialized) {
    return <div role="status" className="grid min-h-[60vh] place-items-center text-content-muted">Checking access…</div>;
  }
  if (!auth.accessToken) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  if (!canAccessStudio(auth)) {
    return (
      <main className="mx-auto grid min-h-[65vh] max-w-md place-content-center gap-3 px-6 text-center">
        <ShieldCheck className="mx-auto h-7 w-7 text-content-accent" aria-hidden="true" />
        <h1 className="text-2xl font-semibold text-content-primary">Administrator access required</h1>
        <p className="text-content-muted">Studio is available to authorized Upwrite administrators.</p>
        <Link className="font-medium text-content-accent" to="/">Back to Upwrite</Link>
      </main>
    );
  }
  return <Outlet />;
};
