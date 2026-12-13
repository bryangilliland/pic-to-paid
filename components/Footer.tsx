export function Footer() {
  return (
    <footer className="mt-auto border-t border-line bg-cream">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>Photo-to-Paid — built on AWS Amplify (Postgres · Better Auth · Data API), Amazon S3, Amazon Bedrock and EventBridge.</p>
        <p>
          Built by <a href="https://codeyworks.com" className="font-semibold text-navy underline decoration-rust/60 underline-offset-2 hover:text-rust">CodeyWorks</a> · Fort Worth, TX
        </p>
      </div>
    </footer>
  );
}
