import { useEffect, useEffectEvent, useState } from "react";
import type { PickedPhoto } from "@/model";
import { readFiles } from "./pickPhotos";

const isTyping = () => document.activeElement?.matches("input, textarea") === true;

/** Photos that are dropped anywhere on the page or pasted. True while files are over the window. */
export const useFileDrop = (onPhotos: (photos: readonly PickedPhoto[]) => void, enabled = true) => {
  const [isOver, setIsOver] = useState(false);
  const take = useEffectEvent((files: readonly File[]) => void readFiles(files).then(onPhotos));

  useEffect(() => {
    if (!enabled) return;
    const onDragOver = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      setIsOver(true);
    };
    const onDragLeave = ({ relatedTarget }: DragEvent) => {
      // Only leaving the window has no next element.
      if (relatedTarget === null) setIsOver(false);
    };
    const onDrop = (event: DragEvent) => {
      const files = [...(event.dataTransfer?.files ?? [])];
      if (files.length === 0) return;
      event.preventDefault();
      setIsOver(false);
      take(files);
    };
    const onPaste = ({ clipboardData }: ClipboardEvent) => {
      const files = [...(clipboardData?.files ?? [])];
      const hasText = clipboardData?.types.includes("text/plain") === true;
      if (files.length > 0 && !(hasText && isTyping())) take(files);
    };
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
      window.removeEventListener("paste", onPaste);
      setIsOver(false);
    };
  }, [enabled]);
  return isOver;
};
