// Thrown by module actions for problems to show the user (status = HTTP status of the response)
class ModuleActionError extends Error {
    constructor(message, status = 400) {
        super(message);
        this.status = status;
    }
}

module.exports = ModuleActionError;
