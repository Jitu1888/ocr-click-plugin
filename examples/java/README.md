# OCR Click Plugin - Java Examples

This directory contains Java examples for using the OCR Click Plugin with Appium.

## Prerequisites

1. **Java 11 or higher**
2. **Maven** (for dependency management)
3. **Appium Server** with OCR Click Plugin installed
4. **Android device/emulator** or iOS device/simulator

## Setup

### 1. Install Dependencies

Add the following dependencies to your `pom.xml`:

```xml
<dependencies>
    <!-- Appium Java Client -->
    <dependency>
        <groupId>io.appium</groupId>
        <artifactId>java-client</artifactId>
        <version>8.6.0</version>
    </dependency>

    <!-- Selenium WebDriver -->
    <dependency>
        <groupId>org.seleniumhq.selenium</groupId>
        <artifactId>selenium-java</artifactId>
        <version>4.15.0</version>
    </dependency>

    <!-- JSON processing -->
    <dependency>
        <groupId>org.json</groupId>
        <artifactId>json</artifactId>
        <version>20231013</version>
    </dependency>

    <!-- TestNG for testing -->
    <dependency>
        <groupId>org.testng</groupId>
        <artifactId>testng</artifactId>
        <version>7.8.0</version>
        <scope>test</scope>
    </dependency>
</dependencies>
```

### 2. Install Maven Dependencies

```bash
mvn clean install
```

## Usage Examples

### Basic Text Click

```java
import io.appium.java_client.AppiumDriver;
import java.util.HashMap;
import java.util.Map;

// Click on text "Games"
Map<String, Object> params = new HashMap<>();
params.put("text", "Games");

Object result = driver.executeScript("mobile: textclick", params);
System.out.println("Result: " + result.toString());
```

### Check Text Existence

```java
// Check if text "Settings" exists
Map<String, Object> params = new HashMap<>();
params.put("text", "Settings");

Object result = driver.executeScript("mobile: checktext", params);

if (result instanceof Map) {
    Map<String, Object> resultMap = (Map<String, Object>) result;
    Boolean isPresent = (Boolean) resultMap.get("isPresent");
    System.out.println("Text found: " + isPresent);
}
```

### Click Specific Occurrence

```java
// Click on the second occurrence of "Button"
Map<String, Object> params = new HashMap<>();
params.put("text", "Button");
params.put("index", 1); // 0-based index (0=first, 1=second, etc.)

Object result = driver.executeScript("mobile: textclick", params);
```

### Advanced Result Parsing

```java
Map<String, Object> params = new HashMap<>();
params.put("text", "Login");

Object result = driver.executeScript("mobile: textclick", params);

if (result instanceof Map) {
    Map<String, Object> resultMap = (Map<String, Object>) result;
    
    Boolean success = (Boolean) resultMap.get("success");
    String message = (String) resultMap.get("message");
    Integer totalMatches = (Integer) resultMap.get("totalMatches");
    Double confidence = (Double) resultMap.get("confidence");
    Boolean imageEnhanced = (Boolean) resultMap.get("imageEnhanced");
    
    System.out.println("Success: " + success);
    System.out.println("Message: " + message);
    System.out.println("Total matches: " + totalMatches);
    System.out.println("Confidence: " + confidence + "%");
    System.out.println("Image enhanced: " + imageEnhanced);
}
```

## Complete Example

### Driver Setup

```java
import io.appium.java_client.android.AndroidDriver;
import io.appium.java_client.remote.MobileCapabilityType;
import org.openqa.selenium.remote.DesiredCapabilities;
import java.net.URL;
import java.time.Duration;

public class OCRExample {
    private AppiumDriver driver;
    
    public void setUp() throws Exception {
        DesiredCapabilities caps = new DesiredCapabilities();
        
        // Android capabilities
        caps.setCapability(MobileCapabilityType.PLATFORM_NAME, "Android");
        caps.setCapability(MobileCapabilityType.DEVICE_NAME, "Android Emulator");
        caps.setCapability(MobileCapabilityType.APP, "/path/to/your/app.apk");
        caps.setCapability("automationName", "UiAutomator2");
        
        driver = new AndroidDriver(new URL("http://127.0.0.1:4723/wd/hub"), caps);
        driver.manage().timeouts().implicitlyWait(Duration.ofSeconds(10));
    }
    
    public void testOCRClick() {
        // Your OCR click code here
        Map<String, Object> params = new HashMap<>();
        params.put("text", "Games");
        params.put("index", 1);
        
        Object result = driver.executeScript("mobile: textclick", params);
        System.out.println("Click result: " + result);
    }
    
    public void tearDown() {
        if (driver != null) {
            driver.quit();
        }
    }
}
```

## Running Tests

### Using Maven

```bash
# Run all tests
mvn test

# Run specific test class
mvn test -Dtest=OCRClickTest

# Run with specific TestNG suite
mvn test -DsuiteXmlFile=testng.xml
```

### Using IDE

1. Import the project into your IDE (IntelliJ IDEA, Eclipse, etc.)
2. Right-click on test files and run them directly

## Common Use Cases

### 1. Login Flow

```java
// Check if login button exists
Map<String, Object> checkParams = new HashMap<>();
checkParams.put("text", "Login");
Object checkResult = driver.executeScript("mobile: checktext", checkParams);

if (checkResult instanceof Map) {
    Map<String, Object> checkMap = (Map<String, Object>) checkResult;
    Boolean isPresent = (Boolean) checkMap.get("isPresent");
    
    if (isPresent != null && isPresent) {
        // Click login button
        Map<String, Object> clickParams = new HashMap<>();
        clickParams.put("text", "Login");
        driver.executeScript("mobile: textclick", clickParams);
    }
}
```

### 2. Navigation

```java
// Navigate through app using text
String[] navigationTexts = {"Menu", "Settings", "Account"};

for (String text : navigationTexts) {
    Map<String, Object> params = new HashMap<>();
    params.put("text", text);
    
    try {
        driver.executeScript("mobile: textclick", params);
        Thread.sleep(1000); // Wait for navigation
    } catch (Exception e) {
        System.err.println("Failed to click: " + text);
    }
}
```

### 3. Form Interaction

```java
// Click on form fields by their labels
String[] fieldLabels = {"Username", "Password", "Email"};

for (String label : fieldLabels) {
    Map<String, Object> params = new HashMap<>();
    params.put("text", label);
    
    try {
        driver.executeScript("mobile: textclick", params);
        // Add your input logic here
    } catch (Exception e) {
        System.err.println("Field not found: " + label);
    }
}
```

## Error Handling

```java
public void safeTextClick(String text, int index) {
    try {
        Map<String, Object> params = new HashMap<>();
        params.put("text", text);
        params.put("index", index);
        
        Object result = driver.executeScript("mobile: textclick", params);
        System.out.println("Success: " + result);
        
    } catch (Exception e) {
        String errorMessage = e.getMessage();
        
        if (errorMessage.contains("not found")) {
            System.err.println("Text not found: " + text);
        } else if (errorMessage.contains("Invalid index")) {
            System.err.println("Invalid index " + index + " for text: " + text);
        } else {
            System.err.println("Unexpected error: " + errorMessage);
        }
    }
}
```

## Best Practices

1. **Always check text existence** before clicking when possible
2. **Handle exceptions** gracefully for better test stability
3. **Use specific text** to avoid false matches
4. **Consider using index** when multiple matches are expected
5. **Add waits** after clicks for UI transitions
6. **Parse detailed results** for debugging and logging

## Troubleshooting

### Common Issues

1. **"Method not implemented" error**
   - Ensure OCR Click Plugin is installed and active
   - Check Appium server logs for plugin loading

2. **"Text not found" errors**
   - Verify text is visible on screen
   - Check text case sensitivity
   - Ensure sufficient wait time for UI to load

3. **Low confidence scores**
   - Check if Sharp image enhancement is working
   - Consider adjusting OCR settings if needed

4. **Multiple matches issues**
   - Use index parameter to specify which occurrence
   - Use more specific text to reduce matches

### Debug Information

Enable detailed logging to see OCR results:

```java
// The plugin automatically logs OCR progress and results
// Check Appium server console for detailed information
```

## iOS Support

For iOS, change the driver setup:

```java
import io.appium.java_client.ios.IOSDriver;

// iOS capabilities
caps.setCapability(MobileCapabilityType.PLATFORM_NAME, "iOS");
caps.setCapability(MobileCapabilityType.DEVICE_NAME, "iPhone Simulator");
caps.setCapability("automationName", "XCUITest");

driver = new IOSDriver(new URL("http://127.0.0.1:4723/wd/hub"), caps);
```

The OCR plugin commands remain the same for both Android and iOS. 