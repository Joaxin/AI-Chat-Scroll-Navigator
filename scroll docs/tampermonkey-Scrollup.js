// ==UserScript==
// @name         ChatGPT/GROK/DEEPSEEK ScrollTop Button
// @namespace    http://tampermonkey.net/
// @version      0.1
// @description  
// @author       Lepturus
// @match        *://chatgpt.com/c/*
// @match        *://chat.deepseek.com/*
// @match        *://grok.com/chat/*
// @icon         https://img1.doubanio.com/favicon.ico
// @icon         https://www.bilibili.com/favicon.ico
// @grant        GM_addStyle
// @license MIT
// ==/UserScript==


(function () {
    'use strict';

    function copy(e, isHTML = true) {
        let obj = document.createElement('input');
        document.body.appendChild(obj);
        obj.value = isHTML ? e.innerText : e.innerHTML;
        obj.select();
        document.execCommand('copy', false);
        obj.remove();
    }

    function initScrollTopBottom(URL = "chatgpt") {
        function getChatContainer() {
            if (URL === "chatgpt") {
                return document.querySelector('.flex.basis-auto.flex-col.grow.overflow-hidden div.relative.h-full div.overflow-y-auto');
            }else if (URL === "grok") {
                return document.querySelector('.scrollbar-gutter-stable'); // Grok's main chat container
            }else if (URL === "deepseek") {
                return document.querySelectorAll('.scrollable')[1]; // Deepseek's main chat container
            }
        }

        function insertScrollButton() {
            if (document.querySelector('#scrollBtn')) return;

            const btn = document.createElement('div');
            btn.id = 'scrollBtn';
            btn.innerHTML = '⬆';
            btn.style.cssText = `
                position: fixed;
                bottom: 50px;
                right: 50px;
                visibility: hidden;
                cursor: pointer;
                width: 40px;
                height: 40px;
                line-height: 40px;
                text-align: center;
                background: rgba(0, 0, 0, 0.5);
                color: white;
                border-radius: 50%;
                font-size: 22px;
                z-index: 9999;
                transition: visibility 0.2s, opacity 0.2s;
                opacity: 0;
            `;
            document.body.appendChild(btn);

            let isAtTop = false;

            btn.addEventListener('click', () => {
                const chatContainer = getChatContainer();
                if (chatContainer) {
                    if (isAtTop) {
                        chatContainer.scrollTo({ top: chatContainer.scrollHeight, behavior: 'smooth' });
                        btn.innerHTML = '⬇';
                    } else {
                        chatContainer.scrollTo({ top: 0, behavior: 'smooth' });
                        btn.innerHTML = '⬆';
                    }
                    isAtTop = !isAtTop;
                }
            });

            // Detect mouse position to show/hide button
            document.addEventListener('mousemove', (e) => {
                const rect = btn.getBoundingClientRect();
                const distance = Math.sqrt(
                    Math.pow(e.clientX - (rect.left + rect.width / 2), 2) +
                    Math.pow(e.clientY - (rect.top + rect.height / 2), 2)
                );
                if (distance < 100) { // Show button if mouse is within 100px radius
                    btn.style.visibility = 'visible';
                    btn.style.opacity = '1';
                } else {
                    btn.style.visibility = 'hidden';
                    btn.style.opacity = '0';
                }
            });

            // Update button state based on scroll position
            const chatContainer = getChatContainer();
            if (chatContainer) {
                chatContainer.addEventListener('scroll', () => {
                    const halfHeight = chatContainer.scrollHeight / 2;
                    if (chatContainer.scrollTop < halfHeight) {
                        isAtTop = true;
                        btn.innerHTML = '⬇';
                    } else {
                        isAtTop = false;
                        btn.innerHTML = '⬆';
                    }
                });
            }
        }

        function init() {
            insertScrollButton();
            setTimeout(init, 1500); // Re-check for dynamic content
        }

        setTimeout(init, 1500);
    }

    if (/chatgpt/.test(document.URL)) {
        initScrollTopBottom("chatgpt");
    }
    if (/grok\.com/.test(document.URL)) {
        initScrollTopBottom("grok");
    }
    if (/deepseek\.com/.test(document.URL)) {
        initScrollTopBottom("deepseek");
    }

})();


// ==UserScript==
// @name         ChatGPT/GROK/DEEPSEEK Scroll Navigator
// @namespace    http://tampermonkey.net/
// @version      0.1
// @description  Adds a smart scroll button for easy navigation in AI chat interfaces
// @author       Lepturus
// @match        *://chatgpt.com/*
// @match        *://chat.deepseek.com/*
// @match        *://grok.com/*
// @icon         https://chatgpt.com/favicon.ico
// @grant        GM_addStyle
// @license      MIT
// @downloadURL https://update.greasyfork.org/scripts/546619/ChatGPTGROKDEEPSEEK%20Scroll%20Navigator.user.js
// @updateURL https://update.greasyfork.org/scripts/546619/ChatGPTGROKDEEPSEEK%20Scroll%20Navigator.meta.js
// ==/UserScript==

(function() {
    'use strict';

    // Configuration for different platforms
    const platformConfig = {
        chatgpt: {
            container: '.flex.basis-auto.flex-col.grow.overflow-hidden div.relative.h-full div.overflow-y-auto',
            name: 'ChatGPT'
        },
        grok: {
            container: '.scrollbar-gutter-stable',
            name: 'Grok'
        },
        deepseek: {
            container: '.scrollable',
            name: 'DeepSeek'
        }
    };

    // Main initialization function
    function initScrollNavigator() {
        let currentPlatform = null;

        // Determine current platform
        if (/chatgpt/.test(location.hostname)) currentPlatform = 'chatgpt';
        else if (/grok/.test(location.hostname)) currentPlatform = 'grok';
        else if (/deepseek/.test(location.hostname)) currentPlatform = 'deepseek';

        if (!currentPlatform) return;

        const config = platformConfig[currentPlatform];
        let scrollButton = null;
        let chatContainer = null;
        let isInitialized = false;

        // Create scroll button
        function createScrollButton() {
            if (document.getElementById('scrollNavigatorBtn')) return;

            scrollButton = document.createElement('div');
            scrollButton.id = 'scrollNavigatorBtn';
            scrollButton.innerHTML = '⬆';
            scrollButton.title = `Scroll to bottom (${config.name})`;

            // Apply styles
            Object.assign(scrollButton.style, {
                position: 'fixed',
                bottom: '20px',
                right: '20px',
                width: '45px',
                height: '45px',
                lineHeight: '45px',
                textAlign: 'center',
                backgroundColor: 'rgba(0, 0, 0, 0.7)',
                color: 'white',
                borderRadius: '50%',
                fontSize: '24px',
                cursor: 'pointer',
                zIndex: '10000',
                opacity: '0',
                transition: 'opacity 0.3s, transform 0.2s',
                transform: 'scale(0.8)',
                pointerEvents: 'none',
                boxShadow: '0 2px 10px rgba(0,0,0,0.3)'
            });

            document.body.appendChild(scrollButton);

            // Button click handler
            scrollButton.addEventListener('click', handleScrollClick);

            // Mouse events for showing/hiding
            scrollButton.addEventListener('mouseenter', () => {
                scrollButton.style.opacity = '1';
                scrollButton.style.transform = 'scale(1)';
            });

            scrollButton.addEventListener('mouseleave', () => {
                if (!isMouseNearButton()) {
                    scrollButton.style.opacity = '0';
                    scrollButton.style.transform = 'scale(0.8)';
                }
            });

            // Show button when mouse approaches screen edge
            document.addEventListener('mousemove', (e) => {
                const rect = scrollButton.getBoundingClientRect();
                const buttonCenterX = rect.left + rect.width / 2;
                const buttonCenterY = rect.top + rect.height / 2;

                const distance = Math.sqrt(
                    Math.pow(e.clientX - buttonCenterX, 2) +
                    Math.pow(e.clientY - buttonCenterY, 2)
                );

                if (distance < 120) {
                    scrollButton.style.opacity = '1';
                    scrollButton.style.transform = 'scale(1)';
                    scrollButton.style.pointerEvents = 'auto';
                } else if (distance > 150 && !scrollButton.matches(':hover')) {
                    scrollButton.style.opacity = '0';
                    scrollButton.style.transform = 'scale(0.8)';
                    scrollButton.style.pointerEvents = 'none';
                }
            });
        }

        // Check if mouse is near button
        function isMouseNearButton() {
            const rect = scrollButton.getBoundingClientRect();
            const buttonCenterX = rect.left + rect.width / 2;
            const buttonCenterY = rect.top + rect.height / 2;

            return (event) => {
                const distance = Math.sqrt(
                    Math.pow(event.clientX - buttonCenterX, 2) +
                    Math.pow(event.clientY - buttonCenterY, 2)
                );
                return distance < 100;
            };
        }

        // Handle scroll button click
        function handleScrollClick() {
            if (!chatContainer) return;

            const isNearTop = chatContainer.scrollTop < 100;

            if (isNearTop) {
                chatContainer.scrollTo({ top: chatContainer.scrollHeight, behavior: 'smooth' });
                scrollButton.innerHTML = '⬆';
                scrollButton.title = 'Scroll to top';
            } else {
                chatContainer.scrollTo({ top: 0, behavior: 'smooth' });
                scrollButton.innerHTML = '⬇';
                scrollButton.title = 'Scroll to bottom';
            }
        }

        // Find chat container
        function findChatContainer() {
            try {
                if (currentPlatform === 'deepseek') {
                    const containers = document.querySelectorAll(config.container);
                    if (containers.length > 1) return containers[1];
                    return containers[0];
                }
                return document.querySelector(config.container);
            } catch (error) {
                console.error('Error finding chat container:', error);
                return null;
            }
        }

        // Update button state based on scroll position
        function updateButtonState() {
            if (!chatContainer || !scrollButton) return;

            const scrollThreshold = 100;
            const isNearTop = chatContainer.scrollTop < scrollThreshold;
            const isNearBottom = chatContainer.scrollHeight - chatContainer.scrollTop - chatContainer.clientHeight < scrollThreshold;

            if (isNearTop) {
                scrollButton.innerHTML = '⬇';
                scrollButton.title = 'Scroll to bottom';
            } else if (isNearBottom) {
                scrollButton.innerHTML = '⬆';
                scrollButton.title = 'Scroll to top';
            } else {
                scrollButton.innerHTML = '⬇';
                scrollButton.title = 'Scroll to bottom';
            }
        }

        // Initialize the script
        function initialize() {
            if (isInitialized) return;

            chatContainer = findChatContainer();
            if (!chatContainer) {
                setTimeout(initialize, 1000);
                return;
            }

            createScrollButton();

            // Add scroll listener to update button state
            chatContainer.addEventListener('scroll', updateButtonState);

            // Initial update
            updateButtonState();

            isInitialized = true;
            console.log(`Scroll Navigator initialized for ${config.name}`);
        }

        // Start initialization
        initialize();

        // Reinitialize if DOM changes (for SPA navigation)
        const observer = new MutationObserver(() => {
            if (!chatContainer || !document.contains(chatContainer)) {
                isInitialized = false;
                chatContainer = null;
                initialize();
            }
        });

        observer.observe(document.body, { childList: true, subtree: true });
    }

    // Start when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initScrollNavigator);
    } else {
        initScrollNavigator();
    }
})();