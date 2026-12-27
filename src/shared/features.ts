// Parts of the hub that can be hidden without removing them.

/**
 * Chat: direct messages, groups, communities, voice channels and calls. While this is false every way in is hidden (the chat
 * button, search, Home, profiles, notification settings, the app guide) and its pages go to Home. The data, the server routes
 * and the background jobs stay as they are, so setting it back to true brings everything back.
 */
export const CHAT_ENABLED: boolean = false;
