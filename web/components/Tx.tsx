import { shortHash, txUrl } from "@/lib/format";

/** İşlem hash'i. Explorer adresi varsa tıklanabilir link olur. */
export function Tx({ hash }: { hash: string }) {
  const url = txUrl(hash);
  if (!url) return <code className="tx">{shortHash(hash)}</code>;
  return (
    <a className="tx" href={url} target="_blank" rel="noreferrer">
      {shortHash(hash)} ↗
    </a>
  );
}
