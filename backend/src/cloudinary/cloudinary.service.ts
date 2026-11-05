import {
  Inject,
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  UploadApiErrorResponse,
  UploadApiOptions,
  UploadApiResponse,
  v2 as Cloudinary,
} from 'cloudinary';
import { CLOUDINARY } from './cloudinary.constants';

export interface MediaUploadOptions {
  /** Any extra Cloudinary upload options (tags, public_id, eager transforms, ...). */
  options?: UploadApiOptions;
}

/**
 * Hard ceiling for a single Cloudinary transfer. Videos can be ~100 MB,
 * so this must cover a slow upstream — but a genuinely stalled stream
 * must reject rather than leave the HTTP request hanging forever.
 * Callers can still override via options.timeout.
 */
const CLOUDINARY_UPLOAD_TIMEOUT_MS = 240_000;

/**
 * Reusable wrapper around the Cloudinary SDK.
 * Upload/delete operations live here so later features never
 * touch the SDK or folder names directly.
 */
@Injectable()
export class CloudinaryService implements OnModuleInit {
  private readonly logger = new Logger(CloudinaryService.name);

  constructor(
    @Inject(CLOUDINARY) private readonly cloudinary: typeof Cloudinary,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Verifies configuration at startup. Non-fatal by design: the API can
   * still serve non-media routes if Cloudinary is misconfigured, but the
   * failure is loud in the logs and every media call throws.
   */
  async onModuleInit(): Promise<void> {
    if (!this.isConfigured()) {
      this.logger.warn(
        'Cloudinary credentials are missing or incomplete ' +
          '(CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET). ' +
          'Media operations will fail until .env is configured.',
      );
      return;
    }

    try {
      await this.cloudinary.api.ping();
      this.logger.log(
        `Cloudinary connected (cloud: ${this.cloudinary.config().cloud_name})`,
      );
    } catch (error) {
      this.logger.warn(
        `Cloudinary configured but ping failed — check credentials/network: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  /** True when all three required credentials are present. */
  private isConfigured(): boolean {
    return Boolean(
      this.configService.get<string>('CLOUDINARY_CLOUD_NAME') &&
        this.configService.get<string>('CLOUDINARY_API_KEY') &&
        this.configService.get<string>('CLOUDINARY_API_SECRET'),
    );
  }

  private ensureConfigured(): void {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, ' +
          'CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in the environment.',
      );
    }
  }

  private normalizeUploadError(error: unknown): ServiceUnavailableException {
    const message =
      error instanceof Error
        ? error.message
        : ((error as UploadApiErrorResponse)?.message ?? 'Cloudinary error');
    return new ServiceUnavailableException(`Cloudinary request failed: ${message}`);
  }

  /**
   * Upload an image into a Cloudinary folder — usually a
   * CloudinaryFolder member or a subfolder like `listings/{id}`.
   * `file` may be a local path, remote URL, data URI, or Buffer.
   */
  async uploadImage(
    file: string | Buffer,
    folder: string,
    { options = {} }: MediaUploadOptions = {},
  ): Promise<UploadApiResponse> {
    this.ensureConfigured();
    return this.upload(file, folder, { ...options, resource_type: 'image' });
  }

  /**
   * Upload a video into a Cloudinary folder — usually a
   * CloudinaryFolder member or a subfolder like `listings/{id}`.
   * `file` may be a local path, remote URL, data URI, or Buffer.
   */
  async uploadVideo(
    file: string | Buffer,
    folder: string,
    { options = {} }: MediaUploadOptions = {},
  ): Promise<UploadApiResponse> {
    this.ensureConfigured();
    return this.upload(file, folder, { ...options, resource_type: 'video' });
  }

  /**
   * Delete an asset by public_id.
   * Returns the raw Cloudinary result, e.g. { result: 'ok' | 'not found' }.
   */
  async deleteMedia(
    publicId: string,
    resourceType: 'image' | 'video' = 'image',
  ): Promise<{ result: string }> {
    this.ensureConfigured();
    try {
      return (await this.cloudinary.uploader.destroy(publicId, {
        resource_type: resourceType,
      })) as { result: string };
    } catch (error) {
      throw this.normalizeUploadError(error);
    }
  }

  /** Fetch metadata for an asset — supports media management features. */
  async getResource(
    publicId: string,
    resourceType: 'image' | 'video' = 'image',
  ): Promise<Record<string, unknown>> {
    this.ensureConfigured();
    try {
      return (await this.cloudinary.api.resource(publicId, {
        resource_type: resourceType,
      })) as Record<string, unknown>;
    } catch (error) {
      throw this.normalizeUploadError(error);
    }
  }

  /**
   * Internal test helper: pings the Cloudinary account.
   * Use to smoke-test credentials; throws when unauthenticated.
   */
  async verifyConnection(): Promise<{ status: string }> {
    this.ensureConfigured();
    try {
      return (await this.cloudinary.api.ping()) as { status: string };
    } catch (error) {
      throw this.normalizeUploadError(error);
    }
  }

  private async upload(
    file: string | Buffer,
    folder: string,
    options: UploadApiOptions,
  ): Promise<UploadApiResponse> {
    try {
      if (Buffer.isBuffer(file)) {
        return await new Promise<UploadApiResponse>((resolve, reject) => {
          const stream = this.cloudinary.uploader.upload_stream(
            {
              timeout: CLOUDINARY_UPLOAD_TIMEOUT_MS,
              ...options,
              folder,
            },
            (error, result) => {
              if (error || !result) {
                reject(error ?? new Error('Upload returned no result'));
                return;
              }
              resolve(result);
            },
          );
          stream.end(file);
        });
      }
      return await this.cloudinary.uploader.upload(file, { ...options, folder });
    } catch (error) {
      throw this.normalizeUploadError(error);
    }
  }
}
