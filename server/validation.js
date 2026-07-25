import { z } from 'zod';

// Project Creation Schema
export const projectCreationSchema = z.object({
  name: z.string().min(1, 'Project name is required').max(255, 'Project name must be less than 255 characters'),
  clientName: z.string().min(1, 'Client name is required').max(255, 'Client name must be less than 255 characters'),
  totalBudget: z.string().optional().default('TBD'),
  color: z.string().optional().default('#C9A84C'),
  description: z.string().optional().default(''),
  categories: z.array(z.object({
    name: z.string().min(1, 'Category name is required').max(255, 'Category name must be less than 255 characters'),
    color: z.string().optional().default('#C9A84C'),
    contributionWeight: z.number().min(0, 'Contribution weight must be positive').default(1),
    tasks: z.array(z.object({
      taskName: z.string().min(1, 'Task name is required').max(500, 'Task name must be less than 500 characters'),
      weightage: z.number().min(0, 'Task weightage must be non-negative').default(0),
      isCompleted: z.boolean().default(false)
    })).optional().default([])
  })).optional().default([])
});

// Message Schema
export const messageSchema = z.object({
  projectId: z.string().uuid('Invalid project ID format'),
  sender: z.enum(['admin', 'client'], { 
    errorMap: () => ({ message: 'Sender must be either "admin" or "client"' })
  }),
  text: z.string().min(1, 'Message text cannot be empty').max(2000, 'Message text must be less than 2000 characters')
});

// Auth Schema
export const authSchema = z.object({
  name: z.string().min(1, 'Name is required').optional(),
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters long')
});

// Validation middleware factory
export function validateRequest(schema) {
  return (req, res, next) => {
    console.log('Validation middleware - req.body:', req.body);
    try {
      const validatedData = schema.parse(req.body);
      console.log('Validation middleware - validation passed');
      req.body = validatedData;
      next();
    } catch (error) {
      console.log('Validation middleware - validation failed:', error.errors);
      if (error instanceof z.ZodError) {
        const errorMessages = error.errors.map(err => ({
          field: err.path.join('.'),
          message: err.message
        }));
        return res.status(400).json({ 
          error: 'Validation failed', 
          details: errorMessages 
        });
      }
      return res.status(400).json({ 
        error: 'Invalid request data' 
      });
    }
  };
}
