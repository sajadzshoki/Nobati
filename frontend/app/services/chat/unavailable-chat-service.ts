import type { EntityId } from '~/types/common'
import type { ChatConversation, ChatMessage } from '~/types/chat'
import type { ChatService } from './chat-service'

/** حالت api بدون endpoint چت — بدون دادهٔ ساختگی mock. */
export class UnavailableChatService implements ChatService {
  async listConversations(): Promise<ChatConversation[]> {
    return []
  }

  async listMessages(_conversationId: EntityId): Promise<ChatMessage[]> {
    return []
  }
}
