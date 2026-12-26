export default function SubmittedPanel({
  email,
}: {
  token: string;
  email: string;
  hasLogin: boolean;
}) {
  return (
    <div className="rounded-lg border border-burnt/40 bg-white p-8 text-center shadow-sm">
      <h2 className="mb-3 text-2xl font-semibold text-burnt">Documents received</h2>
      <p className="text-ink/80">
        Thank you. We have received your documents and our team will review them. We will contact
        you at <strong>{email}</strong> if we need anything else.
      </p>
    </div>
  );
}