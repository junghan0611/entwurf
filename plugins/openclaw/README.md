# OpenClaw and Entwurf

**One bot, one Home.** Connect Entwurf to the OpenClaw session the bot already owns: `agent:<agentId>:main`. Its garden id addresses that existing Home; it is not a second conversation or a copy of the bot. Do not create another session for Entwurf, clear main, or import or move chat history to connect it.

Follow [OpenClaw setup](../../docs/setup-clean-host.md#2d-optional-openclaw-native-plugin-160) for the Gateway scope, the existing-session checks, the pin, the declaration, birth and the address check. A bot that already has an address on another key retires that address first; it is never moved or reused ([register the bot's existing main session](../../docs/setup-clean-host.md#register-the-bots-existing-main-session)).

A send receipt records how the message was dispatched, not that the bot read it or replied. The Gateway and OpenClaw own the bot's session and conversation; Entwurf adds an address and delivery, never a transcript of its own.
