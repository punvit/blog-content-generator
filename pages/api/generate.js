import Airtable from 'airtable';

const airtable = new Airtable({
  apiKey: process.env.AIRTABLE_API_KEY,
});

const base = airtable.base(process.env.AIRTABLE_BASE_ID);
const table = base('Tasks');

export default async function handler(req, res) {
  if (req.method === 'POST') {
    try {
      const { title, slug, topic, keywords } = req.body;

      // Validate input
      if (!title || !slug || !topic) {
        return res.status(400).json({
          error: 'Title, slug, and topic are required',
        });
      }

      // Call AI API to generate content
      const openaiResponse = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: 'gpt-4',
          messages: [
            {
              role: 'system',
              content: 'You are a professional blog content writer. Write high-quality, SEO-optimized blog posts.',
            },
            {
              role: 'user',
              content: `Write a comprehensive blog post about: ${topic}\nKeywords to include: ${keywords || 'none specified'}\nMake it about 1500-2000 words.`,
            },
          ],
          temperature: 0.7,
          max_tokens: 2000,
        }),
      });

      if (!openaiResponse.ok) {
        throw new Error('Failed to generate content from OpenAI');
      }

      const aiData = await openaiResponse.json();
      const generatedContent = aiData.choices[0].message.content;

      // Extract meta data from generated content
      const metaTitle = generatedContent.split('\n')[0].substring(0, 60);
      const metaDescription = generatedContent.split('\n').slice(1, 3).join(' ').substring(0, 160);

      // Create record in Airtable
      const record = await table.create({
        Name: title,
        Title: title,
        Slug: slug,
        Content: generatedContent,
        MetaTitle: metaTitle,
        MetaDescription: metaDescription,
        Status: 'draft',
        PublishDate: new Date().toISOString().split('T')[0],
      });

      return res.status(201).json({
        success: true,
        message: 'Blog post generated and saved',
        record: record,
        content: generatedContent,
      });
    } catch (error) {
      console.error('Error:', error);
      return res.status(500).json({
        error: 'Failed to generate blog post',
        details: error.message,
      });
    }
  } else if (req.method === 'GET') {
    try {
      // Retrieve all blog posts from Airtable
      const records = await table.select().all();

      const posts = records.map((record) => ({
        id: record.id,
        ...record.fields,
      }));

      return res.status(200).json({
        success: true,
        posts: posts,
        total: posts.length,
      });
    } catch (error) {
      console.error('Error:', error);
      return res.status(500).json({
        error: 'Failed to retrieve blog posts',
        details: error.message,
      });
    }
  } else {
    return res.status(405).json({ error: 'Method not allowed' });
  }
}
