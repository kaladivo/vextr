import { useI18n } from "@/i18n";
import type { PhotoProblem } from "@/model";

export const usePhotoProblemWords = () => {
  const { t } = useI18n();
  return (problem: PhotoProblem) =>
    t(problem === "too large" ? "newOffer.details.photoTooLarge" : "everywhere.errors.notPicture");
};
