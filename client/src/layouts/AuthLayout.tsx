import { Outlet, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { BrandLogo } from "../components/brand/BrandLogo";
import { AuthBrandPanel } from "../components/auth/AuthBrandPanel";
import { AUTH_TRANSITION } from "../components/auth/authMotion";
import { useReducedMotionPreference } from "../motion/system";

export const AuthLayout = () => {
  const { pathname } = useLocation();
  const reducedMotion = useReducedMotionPreference();

  const isWideForm = pathname === "/register";

  return (
    <main className="auth-shell grid grid-cols-1 bg-canvas text-content-primary lg:grid-cols-[1.04fr_0.96fr]">
      <section className="auth-left-pane flex flex-col justify-center px-6 sm:px-10 lg:px-14 xl:px-20">
        <div
          className={`mx-auto w-full transition-[max-width] duration-300 ${
            isWideForm ? "max-w-[464px]" : "max-w-[448px]"
          }`}
        >
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={AUTH_TRANSITION.step(reducedMotion)}
            className="auth-brand-header mb-8"
          >
            <BrandLogo size="md" />
          </motion.div>

          <motion.div
            key={pathname}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={AUTH_TRANSITION.step(reducedMotion)}
          >
            <Outlet />
          </motion.div>
        </div>
      </section>

      <AuthBrandPanel />
    </main>
  );
};
