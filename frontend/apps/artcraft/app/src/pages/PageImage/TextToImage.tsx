import "../PageVideo/video-workspace.css";
import "./image-workspace.css";
import { useDynamicImageModels } from "./DynamicImageModels";
import { useCallback, useMemo, useRef } from "react";
import { JobContextType } from "@storyteller/common";
import { PromptBoxImage } from "@storyteller/ui-promptbox";
import { UploadImageMedia, FilterMediaClasses } from "@storyteller/api";
import {
  useTextToImagePageModelList,
  ModelPage,
  ClassyModelSelector,
  useSelectedImageModel,
  useSelectedProviderForModel,
} from "@storyteller/ui-model-selector";
import { ImageModel } from "@storyteller/model-list";
import { useTextToImageStore } from "./TextToImageStore";
import {
  galleryModalLightboxImage,
  galleryModalLightboxMediaId,
  galleryModalLightboxVisible,
  galleryModalLightboxNavPrev,
  galleryModalLightboxNavNext,
} from "@storyteller/ui-gallery-modal";
import { HelpMenuButton } from "@storyteller/ui-help-menu";
import {
  CostCalculatorButton,
  useCostBreakdownModalStore,
} from "@storyteller/ui-pricing-modal";
import { GenerationProvider } from "@storyteller/api-enums";
import {
  localGenerationsToGalleryItems,
  useGalleryData,
  useLastViewedGenerationStore,
  type GalleryItem,
} from "@storyteller/ui-generation-list";
import { useLocalGenerations } from "@storyteller/tauri-api";
import { useDesktopGenerationFeed } from "~/components/generation-feed/useDesktopGenerationFeed";
import { useDesktopUsername } from "~/components/generation-feed/useDesktopUsername";
import { DesktopGenerationGallery } from "~/components/generation-feed/DesktopGenerationGallery";

const PAGE_ID: ModelPage = ModelPage.TextToImage;

const IMAGE_FILTER = [FilterMediaClasses.IMAGE];

interface TextToImageProps {
  imageMediaId?: string;
  imageUrl?: string;
}

const TextToImage = ({ imageMediaId, imageUrl }: TextToImageProps) => {
  const dynamic = useDynamicImageModels();
  const textToImageModelList = useTextToImagePageModelList();
  const startBatch = useTextToImageStore((s) => s.startBatch);

  const selectedImageModel: ImageModel | undefined =
    useSelectedImageModel(PAGE_ID);

  const selectedProvider: GenerationProvider | undefined =
    useSelectedProviderForModel(PAGE_ID, selectedImageModel?.id);

  const imageCredits = useCostBreakdownModalStore(
    (s) => s.estimatedCreditsByPage[PAGE_ID],
  );

  const jobContext: JobContextType = {
    jobTokens: [],
    addJobToken: () => {},
    removeJobToken: () => {},
    clearJobTokens: () => {},
  };

  // The merged generation feed: in-progress / failed from the Tauri task
  // queue, completed history from the library (like the webapp list view).
  const username = useDesktopUsername();
  const feed = useDesktopGenerationFeed({ mediaType: "image" });
  // Images made without an account live on this computer: shown with the library's.
  const localImages = useLocalGenerations();
  const localItems = useMemo(
    () => localGenerationsToGalleryItems(localImages),
    [localImages],
  );
  const gallery = useGalleryData({
    username,
    filterMediaClasses: IMAGE_FILTER,
    excludeUploads: true,
    localItems,
  });

  // Content only — while the gallery is still loading the shell keeps the
  // hero + background up as a splash and fades them out when items land.
  const hasContent =
    feed.inProgress.length > 0 ||
    feed.failed.length > 0 ||
    feed.newlyCompleted.length > 0 ||
    gallery.items.length > 0;

  const newlyCompletedTokens = useMemo(
    () => new Set(feed.newlyCompleted.map((item) => item.id)),
    [feed.newlyCompleted],
  );

  // Flat, time-sorted completed list driving lightbox prev/next navigation.
  const flatCompleted = useMemo(() => {
    const seen = new Set<string>();
    const merged: GalleryItem[] = [];
    for (const item of feed.newlyCompleted) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }
    for (const item of gallery.items) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }
    merged.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    return merged;
  }, [feed.newlyCompleted, gallery.items]);

  const flatCompletedRef = useRef(flatCompleted);
  flatCompletedRef.current = flatCompleted;

  // Open a completed row in the global lightbox (rendered by TopBar's
  // gallery modal); prev/next walk the merged feed order.
  const lastViewedId = useLastViewedGenerationStore((s) => s.id);

  const openInLightbox = useCallback((item: GalleryItem) => {
    useLastViewedGenerationStore.getState().setId(item.id);
    const list = flatCompletedRef.current;
    const index = list.findIndex((i) => i.id === item.id);
    galleryModalLightboxNavPrev.value =
      index > 0 ? () => openInLightbox(list[index - 1]) : null;
    galleryModalLightboxNavNext.value =
      index >= 0 && index < list.length - 1
        ? () => openInLightbox(list[index + 1])
        : null;
    galleryModalLightboxMediaId.value = item.id;
    galleryModalLightboxImage.value = {
      id: item.id,
      label: item.label,
      thumbnail: item.thumbnail,
      fullImage: item.fullImage,
      createdAt: item.createdAt,
      mediaClass: item.mediaClass,
    };
    galleryModalLightboxVisible.value = true;
  }, []);

  return (
    <section className="video-workspace image-workspace text-base-fg">
      <header className="video-workspace-header">
        <div>
          <span className="video-eyebrow">CREATIVE WORKSPACE</span>
          <h1>Image studio</h1>
          <p>Turn an idea into an image worth keeping.</p>
        </div>
        <span className="video-provider">
          {dynamic.model ? "Your connected provider" : "Standard image tools"}
        </span>
      </header>
      <div className="video-workspace-grid">
        <div className="video-composer">
          <h2 className="video-section-title">
            01 <span>Choose your model</span>
          </h2>
          {dynamic.picker}
          {!dynamic.model && (
            <ClassyModelSelector
              variant="embedded"
              items={textToImageModelList}
              page={PAGE_ID}
            />
          )}
          <PromptBoxImage
            studio
            useJobContext={() => {
              return jobContext;
            }}
            uploadImage={UploadImageMedia}
            dynamicImage={dynamic.request}
            selectedModel={dynamic.model ?? selectedImageModel}
            selectedProvider={
              dynamic.model ? GenerationProvider.OpenRouter : selectedProvider
            }
            imageMediaId={imageMediaId}
            url={imageUrl ?? undefined}
            credits={dynamic.model ? null : imageCredits}
            modelSelector={
              !dynamic.model ? (
                <ClassyModelSelector
                  variant="embedded"
                  items={textToImageModelList}
                  page={PAGE_ID}
                />
              ) : undefined
            }
            onEnqueuePressed={async (prompt, count, subscriberId) => {
              const modelLabel =
                (dynamic.model ?? selectedImageModel)?.fullName ?? "";
              startBatch(
                prompt,
                Number(dynamic.request?.parameters.n ?? count),
                modelLabel,
                subscriberId,
                selectedImageModel?.creator,
              );
              // Nudge the feed (and the TopBar task queue) to refetch so the
              // pending row appears immediately.
              window.dispatchEvent(new Event("task-queue-update"));
            }}
          />
          <div className="image-studio-help">
            {dynamic.model ? (
              <span className="video-hint">
                Usage costs: Settings → Accounts
              </span>
            ) : (
              <CostCalculatorButton modelPage={PAGE_ID} />
            )}
            <HelpMenuButton />
          </div>
        </div>
        <aside className="video-results">
          <div className="video-results-header">
            <div>
              <span className="video-eyebrow">YOUR CREATIONS</span>
              <h2>Images & activity</h2>
            </div>
          </div>
          <p className="video-hint">
            Your library, new images and active generations, all in one place.
          </p>
          {!hasContent && (
            <div className="video-empty">
              <div className="video-empty-art" aria-hidden="true">
                <span>◇</span>
              </div>
              <h3>Make room for imagination</h3>
              <p>
                Choose a model, add a reference and describe your next image.
              </p>
              <div className="video-empty-tags">
                <span>Character sheets</span>
                <span>Product images</span>
                <span>Visual stories</span>
              </div>
            </div>
          )}
          <div className="image-studio-gallery">
            <DesktopGenerationGallery
              inProgressJobs={feed.inProgress}
              failedJobs={feed.failed}
              onDismissFailed={feed.dismissFailed}
              newlyCompletedItems={feed.newlyCompleted}
              galleryItems={gallery.items}
              newlyCompletedTokens={newlyCompletedTokens}
              hasMore={gallery.hasMore}
              isLoading={gallery.isLoading}
              isInitialLoading={gallery.isInitialLoading}
              onLoadMore={gallery.loadMore}
              onGalleryItemClick={openInLightbox}
              lastViewedId={lastViewedId}
              enableMakeVideo
              selectable
              selectionBarBottomOffset={24}
            />
          </div>
        </aside>
      </div>
    </section>
  );
};

export default TextToImage;
