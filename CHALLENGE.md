### **Full-stack Software Engineer \- 4-Hour Take-Home Project**

**“Generate and store a USPS Shipping Label”**

The following project is designed to take about 4 hours. This time includes research, design, implementation, and testing. Because the exercise is time-boxed, the result is expected to be a prototype, not a polished product.

The specification is intentionally ambiguous and leaves room for interpretation. Implementing the project will require you to make design choices and use-case assumptions — feel free to explain those assumptions when you submit your work.

### Required tech stack

* Backend: Laravel/PHP (latest stable version)  
* Frontend: React.js  
* Database: MySQL

### Task

Build a web application which uses the EasyPost API ([https\://www\.easypost.com/](https://www.easypost.com/)) to enable users to generate shipping labels. Users should be able to print, store, and view their generated shipping labels at any time.

#### **Requirements**

* Each user should only be able to view their own shipping labels  
* All EasyPost API calls must be made from the backend (not from frontend)

#### **Inputs**

* User credentials  
* From Address and Destination Address (only accept addresses in the United States)  
* Package attributes such as weight and dimensions

#### **Output**

* A USPS shipping label suitable for printing  
* Persistent storage of all created labels  
* User-specific label history

### Deliverables

* Public GitHub repo **or** zipped folder.  
* **README (1-2 pages) with:**  
  * Quick start instructions (including database setup)  
  * Assumptions and "what I’d do next"  
  * Any other relevant instructions

### Other instructions

* Start by using the API key supplied to you. If you’d rather have your own credentials, you can also sign up for a free EasyPost account to generate test API keys.  
* Printing real labels costs money — test labels are perfectly acceptable.  
* Using ChatGPT, Cursor, or other AI tools is perfectly acceptable and encouraged, but be prepared to explain your work. 