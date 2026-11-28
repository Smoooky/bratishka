/** Загрузчик ассетов (docs/09 §3): плейсхолдеры сейчас, реальные спрайты — позже. */

export interface PlaceholderAsset {
  color: string;
  label: string;
}

export type LoadedAsset =
  | { kind: 'placeholder'; placeholder: PlaceholderAsset }
  | { kind: 'image'; image: HTMLImageElement };

export class AssetLoader {
  private placeholders = new Map<string, PlaceholderAsset>();
  private images = new Map<string, HTMLImageElement>();
  private onProgress: ((loaded: number, total: number) => void) | null = null;

  setProgress(cb: (loaded: number, total: number) => void): void {
    this.onProgress = cb;
  }

  /** Плейсхолдер — цветной прямоугольник с подписью. */
  register(name: string, color: string, label: string): void {
    this.placeholders.set(name, { color, label });
  }

  /** Реальный спрайт (используется после продакшна ассетов). */
  async loadImage(name: string, url: string): Promise<void> {
    const img = new Image();
    img.src = url;
    await img.decode();
    this.images.set(name, img);
    this.report();
  }

  get(name: string): LoadedAsset | null {
    const image = this.images.get(name);
    if (image) return { kind: 'image', image };
    const placeholder = this.placeholders.get(name);
    if (placeholder) return { kind: 'placeholder', placeholder };
    return null;
  }

  private report(): void {
    if (this.onProgress) {
      this.onProgress(this.images.size, this.images.size + this.placeholders.size);
    }
  }
}
