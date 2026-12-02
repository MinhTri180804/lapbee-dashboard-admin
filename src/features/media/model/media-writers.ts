import { useMemo } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ProblemError } from '@/shared/api/errors';
import { mediaRepo, type FolderDto } from '../api/repo';
import { mediaKeys } from './adapters';

export type UploadedMedia = { mediaId: string; url: string; width: number; height: number };

export type MediaWriters = {
  /** Id of the last folder in the path; missing folders are created, matched as the backend keys names. */
  ensureFolderPath: (names: string[]) => Promise<string>;
  uploadMediaFile: (
    file: File,
    folderId: string,
    onProgress?: (ratio: number) => void,
  ) => Promise<UploadedMedia>;
};

/** The backend's `normalizeKey` (folder names are unique by it): NFD, no marks, đ → d, lower case. */
function norm(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function fetchFolders(qc: QueryClient): Promise<FolderDto[]> {
  return qc.query({
    queryKey: mediaKeys.folders,
    queryFn: () => mediaRepo.folders.list(),
    staleTime: 0,
  });
}

function find(list: FolderDto[], parentId: string | null, name: string): FolderDto | undefined {
  const target = norm(name);
  return list.find((f) => f.parentId === parentId && norm(f.name) === target);
}

export function createMediaWriters(qc: QueryClient): MediaWriters {
  return {
    async ensureFolderPath(names) {
      let list = await fetchFolders(qc);
      let parentId: string | null = null;
      let created = false;
      for (const raw of names) {
        const name = raw.trim();
        let hit = find(list, parentId, name);
        if (!hit) {
          try {
            const body = parentId ? { name, parentId } : { name };
            hit = await mediaRepo.folders.create(body);
            created = true;
            list = [...list, hit];
          } catch (e) {
            if (!(e instanceof ProblemError) || e.code !== 'FOLDER_NAME_TAKEN') throw e;
            list = await fetchFolders(qc);
            hit = find(list, parentId, name);
            if (!hit) throw e;
          }
        }
        parentId = hit.id;
      }
      if (created) void qc.invalidateQueries({ queryKey: mediaKeys.all });
      if (!parentId) throw new Error('ensureFolderPath needs at least one folder name');
      return parentId;
    },
    async uploadMediaFile(file, folderId, onProgress) {
      const dto = await mediaRepo.upload(file, { folderId }, onProgress);
      void qc.invalidateQueries({ queryKey: mediaKeys.all });
      return { mediaId: dto.id, url: dto.url, width: dto.width, height: dto.height };
    },
  };
}

/** Plain async helpers bound to the app's QueryClient, for flows that run outside a mutation. */
export function useMediaWriters(): MediaWriters {
  const qc = useQueryClient();
  return useMemo(() => createMediaWriters(qc), [qc]);
}
