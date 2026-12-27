declare global {
  namespace Express {
    interface Request {
      mcpAuth?: {
        userId: string;
        authorization: string;
        executionId?: string;
      };
    }
  }
}

export {};
