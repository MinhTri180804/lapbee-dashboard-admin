import { lazy, Suspense } from 'react';
import { Spinner } from '@/shared/ui';

/** Editor.js and its tools load with the editor page only, in their own chunk. */
const PostEditorPage = lazy(() =>
  import('./PostEditorPage').then((m) => ({ default: m.PostEditorPage })),
);

/** `/posts/new` and `/posts/:id`, loaded on first visit. */
export function LazyPostEditorPage() {
  return (
    <Suspense fallback={<Spinner fullPage />}>
      <PostEditorPage />
    </Suspense>
  );
}
