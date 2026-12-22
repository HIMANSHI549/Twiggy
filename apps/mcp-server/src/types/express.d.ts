declare global {
  namespace Express {
    interface Request {
      mcpAuth?: {
        userId: string;
        authorization: string;
      };
    }
  }
}

export {};
