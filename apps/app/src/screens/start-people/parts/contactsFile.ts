import { useEffect, useEffectEvent, useState } from "react";

/** Null when nothing was chosen. */
export const pickContactsFile = () =>
  new Promise<string | null>((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".vcf,text/vcard,text/x-vcard";
    input.addEventListener("cancel", () => resolve(null));
    input.addEventListener("change", () => resolve(input.files?.[0]?.text() ?? null));
    input.click();
  });

/** The whole window takes a dropped file. True while one is over it. */
export const useDroppedFile = (onDrop: (text: string) => void) => {
  const [isOver, setIsOver] = useState(false);
  const read = useEffectEvent(async (file: File | undefined) => file && onDrop(await file.text()));
  useEffect(() => {
    const over = (event: DragEvent) => {
      event.preventDefault();
      setIsOver(true);
    };
    const leave = (event: DragEvent) => {
      if (event.relatedTarget === null) setIsOver(false);
    };
    const drop = (event: DragEvent) => {
      event.preventDefault();
      setIsOver(false);
      void read(event.dataTransfer?.files[0]);
    };
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, []);
  return isOver;
};
