import {
  type ImagePickerAsset,
  type ImagePickerOptions,
  launchCameraAsync,
  launchImageLibraryAsync,
  requestCameraPermissionsAsync,
} from "expo-image-picker";
import type { PickedPhoto } from "@/model";

const options: ImagePickerOptions = { mediaTypes: ["images"], exif: false };

const toPhoto = ({ uri, width, height }: ImagePickerAsset): PickedPhoto => ({ uri, width, height });

/** The library needs no permission, because the system shows it outside of the app. */
export const choosePhotos = async (limit: number): Promise<readonly PickedPhoto[]> => {
  const { assets } = await launchImageLibraryAsync({
    ...options,
    allowsMultipleSelection: true,
    selectionLimit: limit,
  });
  return assets?.map(toPhoto) ?? [];
};

/** A square picture, null when nothing was chosen. */
export const chooseSquare = async (): Promise<PickedPhoto | null> => {
  const { assets } = await launchImageLibraryAsync({ ...options, allowsEditing: true, aspect: [1, 1] });
  const [photo] = assets ?? [];
  return photo ? toPhoto(photo) : null;
};

export const takePhoto = async (): Promise<readonly PickedPhoto[] | "not allowed"> => {
  const { granted } = await requestCameraPermissionsAsync();
  if (!granted) return "not allowed";
  const { assets } = await launchCameraAsync(options);
  return assets?.map(toPhoto) ?? [];
};

const NO_PICTURE = { width: 0, height: 0 };

/** Files of a browser. What is no picture has no size, and the model says so. */
export const readFiles = (files: readonly File[]): Promise<readonly PickedPhoto[]> =>
  Promise.all(
    files.map(async (file) => {
      const { width, height } = await createImageBitmap(file).catch(() => NO_PICTURE);
      return { uri: URL.createObjectURL(file), width, height };
    }),
  );
