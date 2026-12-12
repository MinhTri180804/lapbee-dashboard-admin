/** A library folder the user chose for an upload; `null` keeps the place's default folder. */
export type UploadFolder = { id: string; label: string } | null;

/** What the image editor gives back: the edited file and where to save it. */
export type EditedImage = { file: File; folder: UploadFolder };
