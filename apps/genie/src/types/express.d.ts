declare global {
  namespace Express {
    interface Request {
      genieAuth?: {
        authorization: string;
      };
    }
  }
}

export {};
