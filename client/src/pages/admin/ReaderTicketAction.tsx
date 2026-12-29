import { ArrowUpRight, Tickets } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { type MailCategory } from "../../features/admin/adminApi";
import { convertibleCategories, useCreateTicketMutation, useTicketByEmailQuery } from "../../features/admin/ticketApi";
import { ticketPath } from "./ticketNavigation";

export function ReaderTicketAction({ id, category }: { id: string; category: MailCategory }) {
  const association = useTicketByEmailQuery(id);
  const [create, creation] = useCreateTicketMutation();
  const navigate = useNavigate();
  const active = useRef(false);
  const eligible = convertibleCategories.some((value) => value === category);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  const createFromEmail = async () => {
    try {
      const ticket = await create(id).unwrap();
      if (active.current) navigate(ticketPath(ticket._id));
    } catch {
      // The mutation state displays a retryable error at the action.
    }
  };

  if (association.currentData) {
    const ticket = association.currentData;
    return (
      <div className="studio-reader-ticket">
        <Link to={ticketPath(ticket._id)} className="studio-button">
          <Tickets size={16} aria-hidden="true" /> Open ticket <span>{ticket.reference}</span><ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </div>
    );
  }
  if (!eligible) return null;
  return (
    <div className="studio-reader-ticket">
      {association.isError ? (
        <button type="button" className="studio-button" onClick={() => void association.refetch()}>Retry ticket lookup</button>
      ) : (
        <button type="button" className="studio-button" disabled={association.isLoading || creation.isLoading} onClick={() => void createFromEmail()}>
          <Tickets size={16} aria-hidden="true" /> {creation.isLoading ? "Creating ticket…" : "Create ticket"}
        </button>
      )}
      {creation.isError && <p className="studio-muted" role="alert">Could not create the ticket. Try again.</p>}
    </div>
  );
}
