/**
 * Market Dashboard — Chats Module
 * Manages active chats tab, inline chat room, and order chat modal.
 */

export function createChatsModule({
    apiFetch,
    getImageUrl,
    ui,
    getLanguage,
    t
}) {
    let activeDashboardChatInterval = null;
    let chatPollInterval = null;

    function stopChatPolling() {
        if (activeDashboardChatInterval) {
            clearInterval(activeDashboardChatInterval);
            activeDashboardChatInterval = null;
        }
    }

    function showMarketChatSelection(order) {
        const body = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.75rem;' });

        const custBtn = ui.createElementWithText('button', getLanguage() === 'ar' ? `💬 دردشة مع العميل (${order.customerName})` : `💬 Chat with Customer (${order.customerName})`, ['btn', 'btn-primary', 'btn-block']);
        custBtn.addEventListener('click', () => {
            ui.closeModal();
            openDashboardChat(order.customerId || order.userId, order.customerName);
        });
        body.appendChild(custBtn);

        if (order.captainName) {
            const driverBtn = ui.createElementWithText('button', getLanguage() === 'ar' ? `💬 دردشة مع السائق (${order.captainName})` : `💬 Chat with Driver (${order.captainName})`, ['btn', 'btn-success', 'btn-block']);
            driverBtn.addEventListener('click', () => {
                ui.closeModal();
                openDashboardChat(order.captainId || order.updatorId, order.captainName);
            });
            body.appendChild(driverBtn);
        }

        ui.showModal(
            getLanguage() === 'ar' ? 'اختر مستلم المحادثة' : 'Select Chat Recipient',
            body,
            [{ text: t('cancel'), type: 'secondary', onClick: ui.closeModal }]
        );
    }

    async function renderChatsTab(parent) {
        const wrapper = ui.createElement('div', ['chat-panel-wrapper']);

        const leftPane = ui.createElement('div', ['chat-left-pane']);
        const rightPane = ui.createElement('div', ['chat-right-pane']);

        const emptyState = ui.createElement('div', ['chat-empty-state']);
        const emptyIcon = ui.createElement('div', ['chat-empty-state-icon']);
        emptyIcon.textContent = '💬';
        const emptyText = ui.createElement('div', ['chat-empty-state-text']);
        emptyText.textContent = getLanguage() === 'ar' ? 'اختر محادثة للبدء' : 'Select a chat to start';
        emptyState.appendChild(emptyIcon);
        emptyState.appendChild(emptyText);
        rightPane.appendChild(emptyState);

        const paneHeader = ui.createElement('div', ['chat-pane-header']);
        const headerIcon = ui.createElement('div', ['chat-pane-header-icon']);
        headerIcon.style.background = 'rgba(46,213,115,0.15)';
        headerIcon.textContent = '💬';
        const headerTitle = ui.createElement('div', ['chat-pane-header-title']);
        headerTitle.textContent = getLanguage() === 'ar' ? 'المحادثات النشطة' : 'Active Chats';
        paneHeader.appendChild(headerIcon);
        paneHeader.appendChild(headerTitle);
        leftPane.appendChild(paneHeader);

        const listContainer = ui.createElement('div', ['chat-list-container']);
        leftPane.appendChild(listContainer);

        wrapper.appendChild(leftPane);
        wrapper.appendChild(rightPane);
        parent.appendChild(wrapper);

        try {
            const data = await apiFetch('/api/v1/chats', {
                method: 'PATCH',
                body: JSON.stringify({ pageNumber: 1, pageSize: 30 })
            });
            const chatsList = data && data.result ? data.result : [];

            if (chatsList.length === 0) {
                const noItems = ui.createElement('div', ['chat-no-items']);
                noItems.innerHTML = '<span style="font-size:2rem;opacity:0.3">📭</span>' +
                    (getLanguage() === 'ar' ? 'لا توجد محادثات' : 'No active chats');
                listContainer.appendChild(noItems);
                return;
            }

            const userJson = localStorage.getItem('qs_vendor_user');
            let myId = 0;
            try { if (userJson) myId = JSON.parse(userJson).id; } catch (e) {}

            let activeItem = null;
            chatsList.forEach(chat => {
                const otherUser = chat.creatorId === myId ? chat.recipient : chat.creator;
                const recipientName = otherUser ? otherUser.name : (getLanguage() === 'ar' ? 'مستخدم' : 'User');
                const recipientId = otherUser ? otherUser.id : 0;
                const lastMsgContent = (chat.lastMessage && chat.lastMessage.content) ? chat.lastMessage.content : '';
                const initials = recipientName ? recipientName.charAt(0).toUpperCase() : '?';

                const item = ui.createElement('div', ['chat-item-row']);

                const avatar = ui.createElement('div', ['chat-item-avatar']);
                if (otherUser && otherUser.photo) {
                    const img = document.createElement('img');
                    img.src = getImageUrl(otherUser.photo);
                    img.onerror = () => { avatar.textContent = initials; };
                    avatar.appendChild(img);
                } else {
                    avatar.textContent = initials;
                    avatar.style.background = 'rgba(46,213,115,0.15)';
                    avatar.style.color = 'var(--mkt-color)';
                    avatar.style.fontWeight = '700';
                }

                const info = ui.createElement('div', ['chat-item-info']);
                const nameEl = ui.createElement('div', ['chat-item-name']);
                nameEl.textContent = recipientName;
                const lastMsgEl = ui.createElement('div', ['chat-item-last-msg']);
                lastMsgEl.textContent = lastMsgContent.length > 35 ? lastMsgContent.slice(0, 32) + '...' : lastMsgContent;

                info.appendChild(nameEl);
                info.appendChild(lastMsgEl);
                item.appendChild(avatar);
                item.appendChild(info);

                item.addEventListener('click', () => {
                    if (activeItem) activeItem.classList.remove('active');
                    item.classList.add('active');
                    activeItem = item;
                    renderChatRoom(rightPane, recipientId, recipientName);
                });

                listContainer.appendChild(item);
            });
        } catch (e) {
            console.error('Failed to load chats list:', e);
        }
    }

    function renderChatRoom(container, recipientId, recipientName) {
        stopChatPolling();

        container.replaceChildren();
        container.className = 'chat-right-pane';
        container.style.padding = '0';
        container.style.justifyContent = 'flex-start';
        container.style.alignItems = 'stretch';

        const roomHeader = ui.createElement('div', ['chat-room-header']);
        const headerAvatar = ui.createElement('div', ['chat-item-avatar']);
        headerAvatar.style.width = '36px';
        headerAvatar.style.height = '36px';
        headerAvatar.style.fontSize = '14px';
        headerAvatar.style.background = 'rgba(46,213,115,0.15)';
        headerAvatar.style.color = 'var(--mkt-color)';
        headerAvatar.style.fontWeight = '700';
        headerAvatar.textContent = recipientName ? recipientName.charAt(0).toUpperCase() : '?';
        const roomNameEl = ui.createElement('div', ['chat-room-name']);
        roomNameEl.textContent = recipientName;
        roomHeader.appendChild(headerAvatar);
        roomHeader.appendChild(roomNameEl);
        container.appendChild(roomHeader);

        const messagesContainer = ui.createElement('div', ['chat-messages-area']);
        container.appendChild(messagesContainer);

        const inputRow = ui.createElement('div', ['chat-input-row']);
        const textIn = ui.createElement('input', ['chat-text-input'], {
            type: 'text',
            placeholder: getLanguage() === 'ar' ? 'اكتب رسالة...' : 'Type a message...'
        });
        const sendBtn = ui.createElementWithText('button', getLanguage() === 'ar' ? 'إرسال' : 'Send', ['btn', 'btn-primary']);
        inputRow.appendChild(textIn);
        inputRow.appendChild(sendBtn);
        container.appendChild(inputRow);

        const userJson = localStorage.getItem('qs_vendor_user');
        let myId = 0;
        try { if (userJson) myId = JSON.parse(userJson).id; } catch (e) {}

        const appendMessages = (messages) => {
            messagesContainer.replaceChildren();
            if (messages.length === 0) {
                const noMsg = ui.createElement('div', ['chat-no-items']);
                noMsg.style.marginTop = 'auto';
                noMsg.style.marginBottom = 'auto';
                noMsg.textContent = getLanguage() === 'ar' ? 'لا توجد رسائل بعد' : 'No messages yet';
                messagesContainer.appendChild(noMsg);
                return;
            }
            messages.forEach(msg => {
                const isMe = msg.creatorId === myId;
                const wrapper = ui.createElement('div', ['chat-bubble-wrapper', isMe ? 'mine' : 'theirs']);
                const bubble = ui.createElement('div', ['chat-bubble', isMe ? 'mine' : 'theirs']);
                if (isMe) bubble.style.background = 'var(--mkt-color)';
                bubble.textContent = msg.content || '';
                wrapper.appendChild(bubble);
                messagesContainer.appendChild(wrapper);
            });
            messagesContainer.scrollTop = messagesContainer.scrollHeight;
        };

        let lastMessageCount = 0;
        const loadMessages = async () => {
            try {
                const data = await apiFetch('/api/v1/messages', {
                    method: 'PATCH',
                    body: JSON.stringify({
                        pageNumber: 1,
                        pageSize: 40,
                        targetUserId: recipientId,
                        userId: recipientId
                    })
                });
                const list = data && data.result ? data.result : [];
                list.sort((a, b) => (a.id || 0) - (b.id || 0));
                if (list.length !== lastMessageCount) {
                    lastMessageCount = list.length;
                    appendMessages(list);
                }
            } catch (e) {
                console.error('Failed to load chat messages:', e);
            }
        };

        const handleSend = async () => {
            const text = textIn.value.trim();
            if (!text) return;
            textIn.value = '';

            const wrapper = ui.createElement('div', ['chat-bubble-wrapper', 'mine']);
            const bubble = ui.createElement('div', ['chat-bubble', 'mine']);
            bubble.style.background = 'var(--mkt-color)';
            bubble.textContent = text;
            wrapper.appendChild(bubble);
            messagesContainer.appendChild(wrapper);
            messagesContainer.scrollTop = messagesContainer.scrollHeight;

            try {
                await apiFetch('/api/v1/messages', {
                    method: 'POST',
                    body: JSON.stringify({ recipientId, content: text, messageType: 0 })
                });
                await loadMessages();
            } catch (e) {
                console.error('Failed to send message:', e);
            }
        };

        sendBtn.addEventListener('click', handleSend);
        textIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') handleSend(); });

        loadMessages();
        activeDashboardChatInterval = setInterval(loadMessages, 4000);
    }

    async function openDashboardChat(recipientId, recipientName) {
        if (chatPollInterval) {
            clearInterval(chatPollInterval);
            chatPollInterval = null;
        }

        const modalBody = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; height: 400px; justify-content: space-between;' });

        const messagesContainer = ui.createElement('div', [], {
            id: 'chat-messages-container',
            style: 'flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; padding: 10px; border: 1px solid var(--border-color); border-radius: var(--radius-md); background: #f8f9fa; margin-bottom: 12px;'
        });
        modalBody.appendChild(messagesContainer);

        const inputRow = ui.createElement('div', [], { style: 'display: flex; gap: 8px; align-items: center;' });
        const textIn = ui.createElement('input', ['search-input'], {
            type: 'text',
            placeholder: getLanguage() === 'ar' ? 'اكتب رسالة...' : 'Type a message...',
            style: 'flex: 1; margin: 0;'
        });
        const sendBtn = ui.createElementWithText('button', getLanguage() === 'ar' ? 'إرسال' : 'Send', ['btn', 'btn-primary']);

        inputRow.appendChild(textIn);
        inputRow.appendChild(sendBtn);
        modalBody.appendChild(inputRow);

        const userJson = localStorage.getItem('qs_vendor_user');
        let myId = 0;
        try { if (userJson) myId = JSON.parse(userJson).id; } catch (e) {}

        const appendMessages = (messages) => {
            messagesContainer.replaceChildren();
            if (messages.length === 0) {
                messagesContainer.appendChild(ui.createElementWithText('div', getLanguage() === 'ar' ? 'لا توجد رسائل بعد' : 'No messages yet', [], { style: 'text-align: center; color: var(--text-muted); font-size: 0.85rem; margin-top: auto; margin-bottom: auto;' }));
                return;
            }
            messages.forEach(msg => {
                const isMe = msg.creatorId === myId;
                const bubbleWrapper = ui.createElement('div', [], { style: `display: flex; justify-content: ${isMe ? 'flex-end' : 'flex-start'}; width: 100%;` });
                const bubble = ui.createElementWithText('div', msg.content || '', [], {
                    style: `padding: 8px 12px; border-radius: 12px; max-width: 75%; font-size: 0.85rem; word-break: break-word; ${
                        isMe
                        ? 'background: var(--mkt-color); color: white; border-bottom-right-radius: 2px;'
                        : 'background: #e9ecef; color: var(--color-text-primary); border-bottom-left-radius: 2px;'
                    }`
                });
                bubbleWrapper.appendChild(bubble);
                messagesContainer.appendChild(bubbleWrapper);
            });
            messagesContainer.scrollTop = messagesContainer.scrollHeight;
        };

        let lastMessageCount = 0;
        const loadMessages = async () => {
            try {
                const data = await apiFetch('/api/v1/messages', {
                    method: 'PATCH',
                    body: JSON.stringify({
                        pageNumber: 1,
                        pageSize: 40,
                        targetUserId: recipientId,
                        userId: recipientId
                    })
                });
                const list = data && data.result ? data.result : [];
                list.sort((a, b) => (a.id || 0) - (b.id || 0));
                if (list.length !== lastMessageCount) {
                    lastMessageCount = list.length;
                    appendMessages(list);
                }
            } catch (e) {
                console.error('Failed to load chat messages:', e);
            }
        };

        const handleSend = async () => {
            const text = textIn.value.trim();
            if (!text) return;
            textIn.value = '';

            const bubbleWrapper = ui.createElement('div', [], { style: 'display: flex; justify-content: flex-end; width: 100%;' });
            const bubble = ui.createElementWithText('div', text, [], {
                style: 'padding: 8px 12px; border-radius: 12px; max-width: 75%; font-size: 0.85rem; word-break: break-word; background: var(--mkt-color); color: white; border-bottom-right-radius: 2px;'
            });
            bubbleWrapper.appendChild(bubble);
            messagesContainer.appendChild(bubbleWrapper);
            messagesContainer.scrollTop = messagesContainer.scrollHeight;

            try {
                await apiFetch('/api/v1/messages', {
                    method: 'POST',
                    body: JSON.stringify({
                        recipientId: recipientId,
                        content: text,
                        messageType: 0
                    })
                });
                await loadMessages();
            } catch (e) {
                console.error('Failed to send message:', e);
            }
        };

        sendBtn.addEventListener('click', handleSend);
        textIn.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') handleSend();
        });

        await loadMessages();
        chatPollInterval = setInterval(loadMessages, 4000);

        ui.showModal(
            getLanguage() === 'ar' ? `المحادثة مع ${recipientName}` : `Chat with ${recipientName}`,
            modalBody,
            [
                {
                    text: getLanguage() === 'ar' ? 'إغلاق' : 'Close',
                    type: 'secondary',
                    onClick: () => {
                        if (chatPollInterval) {
                            clearInterval(chatPollInterval);
                            chatPollInterval = null;
                        }
                        ui.closeModal();
                    }
                }
            ]
        );
    }

    return {
        showMarketChatSelection,
        renderChatsTab,
        renderChatRoom,
        openDashboardChat,
        stopChatPolling
    };
}
