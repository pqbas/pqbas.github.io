---
title: Percy Cubas
---

<div class="home">

<div class="home-name">
  <img src="./profile-color.jpg" alt="Percy Cubas">
  <strong>Percy Cubas</strong>
  <span>~ Trujillo, Peru</span>
</div>

<div class="home-intro">
  <p>I'm an <em>AI engineer</em> at <a href="https://www.indracompany.com">Indra</a>, building GenAI systems for enterprise clients.</p>
  <p>I'm also a <em>research collaborator</em> at LABINM, building computer vision systems for robotics applications.</p>
  <p>I went from training models, to running them on a robot in a blueberry field, to serving them on AWS for real users.</p>
  <p>Find my work on <a href="https://github.com/pqbas">GitHub</a>, <a href="https://scholar.google.com/citations?user=KUDiTCAAAAAJ">Google Scholar</a> and <a href="https://www.linkedin.com/in/percy-cubas/">LinkedIn</a>, or <a href="mailto:pcubasm1@gmail.com">email me</a>.</p>
</div>

<div class="home-gallery">
  <figure>
    <img src="./blueberries.jpg" alt="Blueberries detected by ripeness in a Danper field">
    <figcaption>Counting blueberries by ripeness in Danper's fields</figcaption>
  </figure>
  <figure>
    <img src="./edge-detection.jpg" alt="Real-time object detection running on the edge">
    <figcaption>Real-time detection on a Jetson, streamed live</figcaption>
  </figure>
</div>

<section class="home-section">
  <h2>Experience</h2>
  <div class="home-job">
    <div class="chapter">Deploy in the cloud</div>
    <div class="home-row">
      <span class="title">Indra</span>
      <span class="desc">AI Engineer</span>
      <span class="meta">2025 – now</span>
    </div>
    <ul>
      <li>Built an agentic platform on serverless AWS (Lambda, Step Functions, CDK) that lets users query their documents, combining semantic search and spreadsheet queries.</li>
      <li>Built a RAG system for documents with structured and unstructured information, evaluated on a 124-question benchmark with 93% answer relevancy and 87% context recall.</li>
      <li>Built an object detection service on AWS Lambda that finds defects in documents with 81% accuracy.</li>
    </ul>
  </div>
  <div class="home-job">
    <div class="chapter">Ship agents to real customers</div>
    <div class="home-row">
      <span class="title">YaVendió</span>
      <span class="desc">AI Engineer</span>
      <span class="meta">2024 – 2025</span>
    </div>
    <ul>
      <li>Built an MCP server that lets coding agents (Cursor, Claude Code) run internal processes such as prompt management, data cleanup and catalog extraction.</li>
      <li>Built 30+ AI sales agents with OpenAI, Claude and Gemini, using LangSmith tracing to debug failures in real customer conversations.</li>
      <li>Built an API service that loads product catalogs from Excel into the agents, replacing a manual process.</li>
    </ul>
  </div>
  <div class="home-job">
    <div class="chapter">Deploy on the edge</div>
    <div class="home-row">
      <span class="title">UPAO</span>
      <span class="desc">Computer Vision Engineer</span>
      <span class="meta">2024 – 2025</span>
    </div>
    <ul>
      <li>Deployed a real-time object detection system on a robot operating in Danper's commercial blueberry fields, running on the edge (Jetson Xavier).</li>
      <li>Built an automated training pipeline that compares 40 object detection models in parallel on the cloud, cutting model selection from days to ~3 hours.</li>
      <li>Added live video streaming of the detections so operators can monitor the robot from the field.</li>
    </ul>
  </div>
  <div class="home-job">
    <div class="chapter">Where it started, building software</div>
    <div class="home-row">
      <span class="title">IDEGO STANDARD</span>
      <span class="desc">Software Engineer</span>
      <span class="meta">2024</span>
    </div>
    <ul>
      <li>Led a team of 3 developers building Maersk Peru's financial back office, automating bank-transfer validation that was previously manual.</li>
      <li>Built backend microservices in Django for orders, incidents and documents, integrated with Azure.</li>
      <li>Refactored a critical customs-order service, removing duplicated code and preventing duplicate submissions.</li>
    </ul>
  </div>
</section>

<section class="home-section">
  <h2>Projects</h2>
  <a class="home-row" href="https://github.com/pqbas/langchain-kapso">
    <span class="title">langchain-kapso</span>
    <span class="desc">Put any LangGraph agent on WhatsApp</span>
    <span class="meta">Python</span>
  </a>
  <a class="home-row" href="https://github.com/pqbas/zenit">
    <span class="title">Zenit</span>
    <span class="desc">AI customer service for retail banks</span>
    <span class="meta">TypeScript</span>
  </a>
  <a class="home-row" href="https://github.com/pqbas/argos">
    <span class="title">Argos</span>
    <span class="desc">Real-time crop counting on field robots</span>
    <span class="meta">Python</span>
  </a>
</section>

<section class="home-section">
  <h2 class="home-head">Notes <a href="/notes/">All notes</a></h2>
  <a class="home-row" href="/notes/#ai-agents">
    <span class="title">AI agents</span>
    <span class="desc">LangGraph tutorial and LLM security</span>
    <span class="meta">8 notes</span>
  </a>
</section>

<section class="home-section">
  <h2 class="home-head">Publications <a href="https://scholar.google.com/citations?user=KUDiTCAAAAAJ">Google Scholar</a></h2>
  <div class="home-pub">
    <div class="title">Deep Learning Approach for Accurate Pre-Harvest Blueberry Ripeness Classification</div>
    <div class="venue"><span>Workshop at IEEE/RSJ IROS</span><span class="meta">2023</span></div>
  </div>
  <div class="home-pub">
    <div class="title">Artificial Vision Strategy for Ripeness Assessment of Blueberries</div>
    <div class="venue"><span>IEEE INTERCON</span><span class="meta">2023</span></div>
  </div>
  <div class="home-pub">
    <div class="title">Deep Learning-based Segmentation and Classification System for Artichoke Seedling Grading</div>
    <div class="venue"><span>IEEE INTERCON</span><span class="meta">2023</span></div>
  </div>
  <div class="home-pub">
    <a class="title" href="https://doi.org/10.1109/ANDESCON56260.2022.9989578">Detection and Classification of Ventura-Blueberries in Five Levels of Ripeness</a>
    <div class="venue"><span>IEEE ANDESCON</span><span class="meta">2022</span></div>
  </div>
  <div class="home-pub">
    <a class="title" href="https://doi.org/10.1109/ANDESCON56260.2022.9989611">IIoT System for Monitoring and Analysis of the Transplanting Process of the Artichoke Seedling</a>
    <div class="venue"><span>IEEE ANDESCON</span><span class="meta">2022</span></div>
  </div>
</section>

</div>
