import { Upload } from "lucide-react";
import { useRef } from "react";
import { Button } from "../ui/Button";

export const UploadDropzone = ({
  label,
  onFile,
  loading
}: {
  label: string;
  onFile: (file: File) => void;
  loading?: boolean;
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="rounded-lg border border-dashed border-default bg-surface-subtle p-4 text-center">
      <Upload className="mx-auto h-5 w-5 text-content-muted" />
      <p className="mt-2 text-sm text-content-secondary">{label}</p>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFile(file);
        }}
      />
      <Button variant="secondary" size="sm" loading={loading} className="mt-3" onClick={() => inputRef.current?.click()}>
        Choose image
      </Button>
    </div>
  );
};
