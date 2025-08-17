import { BasePlugin } from '@appium/base-plugin';
import Tesseract from 'tesseract.js';
import { NextPluginCallback } from '@appium/types';
import { ExternalDriver } from 'appium/build/lib/appium';
import * as fs from 'fs';
import * as path from 'path';

// Try to import Google Vertex AI, but handle gracefully if not available
let VertexAI: any = null;
try {
  const { VertexAI: VertexAIClass } = require('@google-cloud/vertexai');
  VertexAI = VertexAIClass;
  console.log('✅ Google Cloud Vertex AI SDK loaded successfully');
} catch (error) {
  console.warn('⚠️  Google Cloud Vertex AI SDK not available. AI functionality will be disabled. Install with: npm install @google-cloud/vertexai');
}

// Try to import Sharp, but handle gracefully if not available
let sharp: any = null;
try {
  sharp = require('sharp');
  console.log('✅ Sharp image processing library loaded successfully');
} catch (error) {
  console.warn('⚠️  Sharp not available. Image enhancement will be disabled. Install with: SHARP_IGNORE_GLOBAL_LIBVIPS=1 npm install --include=optional sharp');
}

const SOURCE_URL_REGEX = new RegExp('/session/[^/]+/appium/plugin/textclick');
const CHECK_TEXT_URL_REGEX = new RegExp('/session/[^/]+/appium/plugin/checktext');
const ASK_LLM_URL_REGEX = new RegExp('/session/[^/]+/appium/plugin/askllm');
const ASK_LLM_SIMPLE_URL_REGEX = new RegExp('/session/[^/]+/appium/plugin/askllm-simple');
const EXECUTE_URL_REGEX = new RegExp('/session/[^/]+/execute');

// Tesseract configuration for better accuracy
const TESSERACT_CONFIG = {
  lang: 'eng',
  tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,!?-_@#$%^&*()', // Limit recognized characters
  tessedit_pageseg_mode: '6', // Assume uniform text block
  tessedit_do_invert: '0',
  preserve_interword_spaces: '1',
  tessjs_create_pdf: '0',
  tessjs_create_hocr: '0',
  tessjs_create_tsv: '0',
};

// Minimum confidence threshold for word recognition
const MIN_CONFIDENCE_THRESHOLD = 60;

export class OCRClickPlugin extends BasePlugin {
  shouldAvoidProxy(method: any, route: string, body: any) {
    // Handle plugin routes
    if (SOURCE_URL_REGEX.test(route) || CHECK_TEXT_URL_REGEX.test(route) || ASK_LLM_URL_REGEX.test(route) || ASK_LLM_SIMPLE_URL_REGEX.test(route)) {
      return true;
    }
    
    // Handle execute commands for mobile: textclick, mobile: checktext, and mobile: askllm
    if (EXECUTE_URL_REGEX.test(route) && body?.script) {
      const script = body.script;
      if (script === 'mobile: textclick' || script === 'mobile: checktext' || script === 'mobile: askllm' || script === 'mobile: askllm-simple') {
        return true;
      }
    }
    
    return false;
  }

  async handle(next: NextPluginCallback, driver: ExternalDriver, cmdName: string, ...args: any[]) {
    // Handle execute commands for mobile commands
    if (cmdName === 'execute') {
      const [script, scriptArgs] = args;
      
      if (script === 'mobile: textclick') {
        const params = scriptArgs?.[0] || {};
        const { text, index = 0 } = params;
        
        if (!text) {
          throw new Error('Text parameter is required for mobile: textclick');
        }
        
        return await this.findAndClickText(next, driver, text, index);
      }
      
      if (script === 'mobile: checktext') {
        const params = scriptArgs?.[0] || {};
        const { text } = params;
        
        if (!text) {
          throw new Error('Text parameter is required for mobile: checktext');
        }
        
        return await this.checkTextPresent(next, driver, text);
      }

      if (script === 'mobile: askllm') {
        const params = scriptArgs?.[0] || {};
        const { instruction } = params;
        
        if (!instruction) {
          throw new Error('Instruction parameter is required for mobile: askllm');
        }
        
        return await this.askAI(next, driver, instruction);
      }

      if (script === 'mobile: askllm-simple') {
        const params = scriptArgs?.[0] || {};
        const { instruction } = params;
        
        if (!instruction) {
          throw new Error('Instruction parameter is required for mobile: askllm-simple');
        }
        
        return await this.askAISimple(next, driver, instruction);
      }
    }
    
    // Handle plugin-specific commands
    if (cmdName === 'findAndClickText') {
      const [text, index = 0] = args;
      return await this.findAndClickText(next, driver, text as string, index as number);
    }
    
    if (cmdName === 'checkTextPresent') {
      const [text] = args;
      return await this.checkTextPresent(next, driver, text as string);
    }

    if (cmdName === 'askAI') {
      const [instruction] = args;
      return await this.askAI(next, driver, instruction as string);
    }

    if (cmdName === 'askAISimple') {
      const [instruction] = args;
      return await this.askAISimple(next, driver, instruction as string);
    }
    
    return await next();
  }

  async findAndClickText(next: NextPluginCallback, driver: ExternalDriver, text: string, index: number = 0) {
    try {
      if (!driver.getScreenshot) return;

      // Step 1: Capture screenshot
      const screenshotBase64 = await driver.getScreenshot();
      console.log('Enhancing screenshot for better OCR results...');

      // Step 2: Enhance the screenshot (if Sharp is available)
      const enhancedBase64Image = await this.enhanceScreenshot(screenshotBase64);

      // Step 3: Process the enhanced screenshot with OCR
      console.log('Processing enhanced screenshot with OCR...');
      const result = await Tesseract.recognize(
        Buffer.from(enhancedBase64Image, 'base64'),
        'eng',
        {
          ...TESSERACT_CONFIG,
          logger: (m) => {
            if (m.status === 'recognizing text') {
              console.log(`OCR Progress: ${Math.round(m.progress * 100)}%`);
            }
          }
        }
      );
      
      // Filter words by confidence threshold
      const words = result.data.words.filter(word => word.confidence >= MIN_CONFIDENCE_THRESHOLD);
      
      console.log('OCR result:', words.map(w => ({ text: w.text, confidence: w.confidence })));

      // Step 4: Find all matches for the given text
      const matchingWords = words.filter(word => {
        const normalizedWord = word.text.toLowerCase().trim();
        const normalizedSearchText = text.toLowerCase().trim();
        return normalizedWord.includes(normalizedSearchText);
      });

      if (matchingWords.length === 0) {
        throw new Error(`Text "${text}" not found in the screenshot`);
      }

      if (index < 0 || index >= matchingWords.length) {
        throw new Error(`Invalid index "${index}". Found ${matchingWords.length} matches for text "${text}".`);
      }

      // Step 5: Get the desired match based on index
      const targetWord = matchingWords[index];
      const { x0, y0, x1, y1 } = targetWord.bbox;
      const centerX = (x0 + x1) / 2;
      const centerY = (y0 + y1) / 2;

      console.log(`Text "${targetWord.text}" found at coordinates: (${centerX}, ${centerY}) with confidence: ${targetWord.confidence}%`);

      if (!driver.performActions) return;

      // Step 6: Perform the click action
      await driver.performActions([
        {
          type: 'pointer',
          id: 'finger1',
          actions: [
            { type: 'pointerMove', duration: 0, x: centerX, y: centerY },
            { type: 'pointerDown', button: 0 },
            { type: 'pause', duration: 100 },
            { type: 'pointerUp', button: 0 },
          ],
        },
      ]);

      console.log(`Successfully clicked on text "${text}" at index ${index}`);
      return {
        success: true,
        message: `Clicked on text "${text}" at index ${index}`,
        totalMatches: matchingWords.length,
        confidence: targetWord.confidence,
        imageEnhanced: sharp !== null,
      };
    } catch (err) {
      console.error('Error in findAndClickText:', err);
      throw err;
    }
  }

  async checkTextPresent(next: NextPluginCallback, driver: ExternalDriver, text: string) {
    try {
      if (!driver.getScreenshot) return;

      // Step 1: Capture screenshot
      const screenshotBase64 = await driver.getScreenshot();
      console.log('Enhancing screenshot for OCR text detection...');

      // Step 2: Enhance the screenshot (if Sharp is available)
      const enhancedBase64Image = await this.enhanceScreenshot(screenshotBase64);

      // Step 3: Process the enhanced screenshot with OCR
      console.log('Processing enhanced screenshot with OCR...');
      const result = await Tesseract.recognize(
        Buffer.from(enhancedBase64Image, 'base64'),
        'eng',
        {
          ...TESSERACT_CONFIG,
          logger: (m) => {
            if (m.status === 'recognizing text') {
              console.log(`OCR Progress: ${Math.round(m.progress * 100)}%`);
            }
          }
        }
      );
      
      // Filter words by confidence threshold
      const words = result.data.words.filter(word => word.confidence >= MIN_CONFIDENCE_THRESHOLD);
      
      console.log('OCR result:', words.map(w => ({ text: w.text, confidence: w.confidence })));

      // Step 4: Find all matches for the given text
      const matchingWords = words.filter(word => {
        const normalizedWord = word.text.toLowerCase().trim();
        const normalizedSearchText = text.toLowerCase().trim();
        return normalizedWord.includes(normalizedSearchText);
      });

      const isPresent = matchingWords.length > 0;
      
      // Prepare detailed match information
      const matches = matchingWords.map(word => ({
        text: word.text,
        confidence: word.confidence,
        coordinates: {
          x: (word.bbox.x0 + word.bbox.x1) / 2,
          y: (word.bbox.y0 + word.bbox.y1) / 2
        },
        bbox: word.bbox
      }));

      console.log(`Text "${text}" detection result: ${isPresent ? 'FOUND' : 'NOT FOUND'} (${matchingWords.length} matches)`);

      return {
        success: true,
        isPresent: isPresent,
        totalMatches: matchingWords.length,
        searchText: text,
        matches: matches,
        imageEnhanced: sharp !== null,
        message: isPresent 
          ? `Text "${text}" found with ${matchingWords.length} match(es)`
          : `Text "${text}" not found in the screenshot`
      };
    } catch (err) {
      console.error('Error in checkTextPresent:', err);
      const errorMessage = err instanceof Error ? err.message : String(err);
      return {
        success: false,
        isPresent: false,
        totalMatches: 0,
        searchText: text,
        matches: [],
        imageEnhanced: sharp !== null,
        message: `Error checking text presence: ${errorMessage}`,
        error: errorMessage
      };
    }
  }

  // Helper method to enhance the screenshot (with fallback if Sharp not available)
  async enhanceScreenshot(base64Image: string): Promise<string> {
    if (!sharp) {
      console.log('Sharp not available - using original image without enhancement');
      return base64Image;
    }

    try {
      const imageBuffer = Buffer.from(base64Image, 'base64');

      const enhancedBuffer = await sharp(imageBuffer)
        .grayscale() // Convert to grayscale
        .normalize() // Normalize contrast
        .sharpen({ // Enhanced sharpening
          sigma: 1.5,
          m1: 1.5,
          m2: 2.0,
          x1: 2.0,
          y2: 10,
          y3: 20,
        })
        .gamma(1.2) // Slightly increase gamma for better text contrast
        .median(1) // Remove noise
        .threshold(128) // Binary threshold for clearer text
        .toBuffer();

      return enhancedBuffer.toString('base64');
    } catch (err) {
      console.error('Error enhancing screenshot with Sharp, using original:', err);
      return base64Image; // Fallback to original image
    }
  }

  // New askAI method for Google Vision AI integration
  async askAI(next: NextPluginCallback, driver: ExternalDriver, instruction: string): Promise<any> {
    try {
      console.log(`AI Instruction received: ${instruction}`);
      const takeANewScreenShot = true;
      const sessionId = driver.sessionId || 'unknown-session';

      // Capture a screenshot and convert it to base64
      const screenshotPath = await this.getScreenshotPath(driver, sessionId, takeANewScreenShot);
      const base64Screenshot = fs.readFileSync(screenshotPath, 'base64');

      // Send the instruction and screenshot to Google Vision AI
      const response = await this.askGoogleVisionAI(instruction, base64Screenshot);
      
      return {
        success: true,
        instruction: instruction,
        response: response,
        message: 'AI analysis completed successfully'
      };
    } catch (err) {
      console.error('Error in askAI:', err);
      const errorMessage = err instanceof Error ? err.message : String(err);
      return {
        success: false,
        instruction: instruction,
        response: null,
        message: `Error processing AI request: ${errorMessage}`,
        error: errorMessage
      };
    }
  }

  // Simplified askAI method that returns only the AI response text
  async askAISimple(next: NextPluginCallback, driver: ExternalDriver, instruction: string): Promise<string> {
    try {
      console.log(`AI Simple Instruction received: ${instruction}`);
      const takeANewScreenShot = true;
      const sessionId = driver.sessionId || 'unknown-session';

      // Capture a screenshot and convert it to base64
      const screenshotPath = await this.getScreenshotPath(driver, sessionId, takeANewScreenShot);
      const base64Screenshot = fs.readFileSync(screenshotPath, 'base64');

      // Send the instruction and screenshot to Google Vision AI
      const response = await this.askGoogleVisionAI(instruction, base64Screenshot);
      
      // Extract the AI response text
      let aiResponseText = response?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      
      // Clean the response by removing ```json markers and extra whitespace
      aiResponseText = aiResponseText.replace(/^```json\s*/, '').replace(/\s*```$/, '').trim();
      
      return aiResponseText;
    } catch (err) {
      console.error('Error in askAISimple:', err);
      const errorMessage = err instanceof Error ? err.message : String(err);
      throw new Error(`AI request failed: ${errorMessage}`);
    }
  }

  // Helper method to get screenshot path
  async getScreenshotPath(driver: ExternalDriver, sessionId: string, takeNewScreenshot: boolean = true): Promise<string> {
    if (!driver.getScreenshot) {
      throw new Error('Screenshot functionality not available');
    }

    // Create screenshots directory if it doesn't exist
    const screenshotsDir = path.join(process.cwd(), 'screenshots');
    if (!fs.existsSync(screenshotsDir)) {
      fs.mkdirSync(screenshotsDir, { recursive: true });
    }

    const screenshotPath = path.join(screenshotsDir, `${sessionId}_${Date.now()}.png`);
    
    if (takeNewScreenshot) {
      const screenshotBase64 = await driver.getScreenshot();
      fs.writeFileSync(screenshotPath, screenshotBase64, 'base64');
    }

    return screenshotPath;
  }

  // Google Vision AI integration
  async askGoogleVisionAI(instruction: string, encodedImg: string): Promise<any> {
    console.log(`Google Vision AI instruction received`);
    let response;
    try {
      // Retrieve Google Cloud environment variables
      const projectId = process.env.GOOGLE_PROJECT_ID;
      const location = process.env.GOOGLE_LOCATION;
      const model = process.env.GOOGLE_MODEL;

      // Validate environment variables
      if (!projectId || !location || !model) {
        throw new Error('Google Cloud environment variables are not set. Required: GOOGLE_PROJECT_ID, GOOGLE_LOCATION, GOOGLE_MODEL');
      }

      // Call Vertex AI to process the instruction and image
      response = await this.createNonStreamingMultipartContent(projectId, location, model, encodedImg, instruction);
      console.log("AI Response:", response);
    } catch (error) {
      console.error("Error processing the image or query:", error);
      throw error;
    }
    return response;
  }

  // Google Vertex AI integration
  async createNonStreamingMultipartContent(
    projectId: string, 
    location: string, 
    model: string, 
    encodedImg: string, 
    instruction: string
  ): Promise<any> {
    if (!VertexAI) {
      throw new Error('Google Cloud Vertex AI SDK is not available. Please install it with: npm install @google-cloud/vertexai');
    }

    try {
      // Initialize Vertex AI
      const vertexAI = new VertexAI({
        project: projectId,
        location: location,
      });

      // Get the generative model
      const generativeModel = vertexAI.getGenerativeModel({
        model: model,
      });

      // Prepare the content with proper structure
      const contents = [
        {
          role: 'user',
          parts: [
            {
              text: instruction,
            },
            {
              inlineData: {
                data: encodedImg,
                mimeType: 'image/png',
              },
            }
          ]
        }
      ];

      // Generate content with proper request structure
      const request = {
        contents: contents,
      };

      const response = await generativeModel.generateContent(request);
      
      console.log('Vertex AI response received');
      return response.response;
    } catch (error) {
      console.error('Error calling Vertex AI:', error);
      throw new Error(`Vertex AI API error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

// Define a new method map for Appium commands
OCRClickPlugin.newMethodMap = {
  '/session/:sessionId/appium/plugin/textclick': {
    POST: {
      command: 'findAndClickText',
      payloadParams: {
        required: ['text'],
        optional: ['index'],
      },
    },
  },
  '/session/:sessionId/appium/plugin/checktext': {
    POST: {
      command: 'checkTextPresent',
      payloadParams: {
        required: ['text'],
        optional: [],
      },
    },
  },
  '/session/:sessionId/appium/plugin/askllm': {
    POST: {
      command: 'askAI',
      payloadParams: {
        required: ['instruction'],
        optional: [],
      },
    },
  },
  '/session/:sessionId/appium/plugin/askllm-simple': {
    POST: {
      command: 'askAISimple',
      payloadParams: {
        required: ['instruction'],
        optional: [],
      },
    },
  },
};