'use strict';

/** Something about the conversation itself: the model declined (REFUSED), or a card is no longer open (STALE). */
class AssistantError extends Error {
    constructor(code, message) {
        super(message);
        this.code = code;
    }
}

/**
 * The AI service failed: its key was rejected ("auth"), it is overloaded, rate-limited or out of reach ("busy"),
 * or it rejected the request for another reason ("failed"). The route turns each kind into a plain message.
 */
class ModelError extends Error {
    constructor(kind, cause) {
        super(cause?.message || kind);
        this.kind = kind;
        this.status = cause?.status;
        this.cause = cause;
    }
}

module.exports = { AssistantError, ModelError };
