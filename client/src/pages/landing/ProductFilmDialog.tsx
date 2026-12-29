import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useReducedMotionPreference } from "../../motion/system";
import { FILM_POSTER, FULL_FILM } from "./media";

interface ProductFilmDialogProps {
  trigger: HTMLButtonElement;
  onClose: () => void;
}

export function ProductFilmDialog({ trigger, onClose }: ProductFilmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const reducedMotion = useReducedMotionPreference();
  const [closing, setClosing] = useState(false);
  const [failed, setFailed] = useState(false);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    closeRef.current?.focus({ preventScroll: true });
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      if (trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [trigger]);

  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(onClose, reducedMotion ? 0 : 170);
    return () => window.clearTimeout(timer);
  }, [closing, onClose, reducedMotion]);

  const requestClose = () => {
    videoRef.current?.pause();
    setClosing(true);
  };

  return (
    <dialog
      ref={dialogRef}
      className="uw-film-dialog"
      data-closing={closing}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div className="uw-film-dialog-inner">
        <div className="uw-film-dialog-bar">
          <h2 id={titleId}>The Upwrite Film</h2>
          <button ref={closeRef} type="button" className="uw-icon-button" onClick={requestClose} aria-label="Close film">
            <X aria-hidden="true" />
          </button>
        </div>
        <video
          ref={videoRef}
          src={FULL_FILM}
          poster={FILM_POSTER}
          width={1920}
          height={1080}
          controls
          playsInline
          autoPlay={!reducedMotion}
          preload="metadata"
          aria-label="The complete Upwrite product film"
          onError={() => setFailed(true)}
        >
          <track kind="captions" src="/media/upwrite-film.en.vtt" srcLang="en" label="English" />
        </video>
        {failed && <p className="uw-film-error" role="status">The film could not load. Close the player and try again.</p>}
        <details className="uw-film-description">
          <summary>Film transcript</summary>
          <p>The film asks how much of what you save stays with you. In the Upwrite reader, a passage from <em>How to Learn by Teaching</em> is highlighted: “Explain it in simple words.” A private note asks, “Could I teach this to Sam?”</p>
          <p>In Synthesis, a second source helps connect the ideas: teaching shows you where you get stuck. A flashcard asks what teaching a friend reveals. The answer is where your explanation breaks down.</p>
          <p>An essay titled <em>What Teaching Sam Taught Me</em> is drafted and published to a Living Knowledge Portfolio. The film closes on “Knowledge worth keeping” and upwrite.dev.</p>
        </details>
      </div>
    </dialog>
  );
}
