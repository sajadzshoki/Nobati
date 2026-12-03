/**
 * Ambient types for Capacitor packages used by the mobile shell.
 * Runtime imports stay dynamic where needed so web builds stay resilient.
 */

declare module '@capacitor/preferences' {
  interface PreferencesPlugin {
    get: (options: { key: string }) => Promise<{ value: string | null }>
    set: (options: { key: string; value: string }) => Promise<void>
    remove: (options: { key: string }) => Promise<void>
  }

  export const Preferences: PreferencesPlugin
}

declare module '@capacitor/browser' {
  interface BrowserPlugin {
    open: (options: { url: string }) => Promise<void>
    close: () => Promise<void>
  }

  export const Browser: BrowserPlugin
}

declare module '@capacitor/app' {
  interface AppPlugin {
    addListener: (
      eventName: 'backButton' | 'appUrlOpen' | 'appStateChange',
      listenerFunc: (event: { url?: string; isActive?: boolean }) => void
    ) => Promise<{ remove: () => Promise<void> }>
    getLaunchUrl: () => Promise<{ url: string } | undefined>
  }

  export const App: AppPlugin
}

declare module 'capacitor-secure-storage-plugin' {
  interface SecureStoragePluginInterface {
    get: (options: { key: string }) => Promise<{ value: string }>
    set: (options: { key: string; value: string }) => Promise<void>
    remove: (options: { key: string }) => Promise<{ value: boolean }>
  }

  export const SecureStoragePlugin: SecureStoragePluginInterface
}
